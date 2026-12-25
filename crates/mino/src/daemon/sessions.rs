mod conversation;
mod live;
mod store;
mod subagents;

use std::collections::{HashMap, VecDeque};
use std::path::{Path, PathBuf};
use std::sync::Arc;
use std::time::Duration;

use anyhow::{Context, Result, bail};
use tokio::sync::{Mutex, Notify, watch};
use tokio::task::JoinSet;
use uuid::Uuid;

use mino_proto::{
    Agent, AgentLimits, Checkout, Deleted, Draft, PullRequest, SendDelivery, Session,
    SessionStatus, SessionsStartParams, Status, UsageLimit,
};

use crate::daemon::agent::Agents;
use crate::daemon::projects::{self, Projects};
use crate::daemon::pull_requests::Tracked;
use crate::daemon::sessions::store::Store;
use crate::daemon::terminals::Terminals;
use crate::daemon::uploads::Uploads;
use crate::daemon::{Log, git, shortened, unix_now_ms};

pub use live::LiveSession;
pub use store::{Summary, load_all};

const TITLE_MAX_CHARS: usize = 80;
const REMEMBERED_KEYS: usize = 64;
const SETTLED_AFTER: Duration = Duration::from_hours(1);

#[derive(Debug)]
pub struct Sessions {
    shared: Arc<Shared>,
    worktrees: PathBuf,
    known: Mutex<HashMap<String, Known>>,
    started_keys: Mutex<VecDeque<(String, String)>>,
}

#[derive(Debug)]
pub struct Shared {
    pub root: PathBuf,
    pub agents: Arc<dyn Agents>,
    pub projects: Arc<Projects>,
    pub uploads: Arc<Uploads>,
    pub log: Log,
    pub pull_request_check: Notify,
    pub list: watch::Sender<Vec<Session>>,
    pub status: watch::Sender<Status>,
}

impl Shared {
    fn publish(&self, session: &Session) {
        self.list.send_if_modified(|list| {
            match list.iter_mut().find(|known| known.id == session.id) {
                Some(known) if known == session => return false,
                Some(known) => known.clone_from(session),
                None => list.push(session.clone()),
            }
            true
        });
    }

    fn limited(&self, agent: Agent, limits: Vec<UsageLimit>) {
        self.status
            .send_if_modified(|status| merge_limits(&mut status.limits, agent, limits));
    }

    fn forget(&self, id: &str) {
        self.list
            .send_modify(|list| list.retain(|session| session.id != id));
    }
}

#[derive(Debug)]
enum Known {
    Saved(Box<Summary>),
    Live(Arc<LiveSession>),
}

#[derive(Debug)]
struct Place {
    folder: PathBuf,
    worktree_branch: Option<String>,
}

impl Sessions {
    pub fn new(shared: Shared, worktrees: PathBuf, saved: Vec<Summary>) -> Self {
        let sessions = saved.iter().map(|summary| summary.session.clone());
        shared.list.send_replace(sessions.collect());
        let known = saved
            .into_iter()
            .map(|summary| (summary.session.id.clone(), Known::Saved(Box::new(summary))))
            .collect();
        Self {
            shared: Arc::new(shared),
            worktrees,
            known: Mutex::new(known),
            started_keys: Mutex::default(),
        }
    }

    pub fn subscribe(&self) -> watch::Receiver<Vec<Session>> {
        self.shared.list.subscribe()
    }

    pub async fn get(&self, id: &str) -> Result<Arc<LiveSession>> {
        let mut known = self.known.lock().await;
        let entry = known.get_mut(id).context("unknown session")?;
        let summary = match entry {
            Known::Live(session) => return Ok(Arc::clone(session)),
            Known::Saved(summary) => Summary::clone(summary),
        };
        let session = LiveSession::load(Arc::clone(&self.shared), summary).await?;
        *entry = Known::Live(Arc::clone(&session));
        Ok(session)
    }

    pub async fn start_once(&self, params: SessionsStartParams) -> Result<Session> {
        let Some(key) = params.key.clone() else {
            return self.start(params).await;
        };
        let mut started_keys = self.started_keys.lock().await;
        if let Some((_, id)) = started_keys.iter().find(|(known, _)| known == &key) {
            return Ok(self.get(id).await?.session().await);
        }
        let session = self.start(params).await?;
        if started_keys.len() == REMEMBERED_KEYS {
            started_keys.pop_front();
        }
        started_keys.push_back((key, session.id.clone()));
        Ok(session)
    }

    pub async fn start(&self, params: SessionsStartParams) -> Result<Session> {
        let title = title_of(&params.draft);
        let place = self
            .place(params.project.as_deref(), &params.checkout, &title)
            .await?;
        let id = Uuid::new_v4().to_string();
        let (model, effort) = (params.choice.model.clone(), params.choice.effort.clone());
        let session = Session {
            id: id.clone(),
            title,
            choice: params.choice,
            project: params.project,
            worktree_branch: place.worktree_branch,
            pull_request: None,
            status: SessionStatus::Idle,
            is_unread: false,
            is_archived: false,
            is_archive_suggested: false,
            is_pinned: false,
            queued: Vec::new(),
            updated_at_ms: unix_now_ms(),
            working_since_ms: None,
            latest: None,
            background: Vec::new(),
            delay: None,
            context: None,
        };
        Store::new(&self.shared.root, &id).create().await?;
        let summary = Summary {
            session,
            folder: place.folder,
            cleared: None,
            last_branch: None,
            is_renamed: false,
            has_archive_suggestion: false,
            resume: None,
        };
        let live = LiveSession::new(Arc::clone(&self.shared), summary);
        self.known
            .lock()
            .await
            .insert(id, Known::Live(Arc::clone(&live)));
        live.send(params.draft, model, effort, SendDelivery::Steer)
            .await?;
        Ok(live.session().await)
    }

    pub async fn rename(&self, id: &str, title: &str) -> Result<()> {
        let mut lines = title.lines().map(str::trim);
        let title = lines
            .find(|line| !line.is_empty())
            .context("type a name first")?;
        let session = self.get(id).await?;
        session.rename(shortened(title, TITLE_MAX_CHARS)).await;
        Ok(())
    }

    pub async fn delete(&self, id: &str) -> Result<Deleted> {
        let known = self.known.lock().await.remove(id);
        let summary = match known.context("unknown session")? {
            Known::Live(session) => {
                session.delete().await;
                session.summary().await
            }
            Known::Saved(summary) => *summary,
        };
        self.shared.forget(id);
        let store = Store::new(&self.shared.root, id);
        let uploads = store.uploads().await.unwrap_or_default();
        store.delete().await?;
        for upload in uploads {
            self.shared.uploads.remove(&upload).await?;
        }
        let kept_worktree = self.remove_worktree(&summary).await;
        Ok(Deleted { kept_worktree })
    }

    pub async fn clear_folder(&self, id: &str) {
        let cleared = match self.get(id).await {
            Ok(session) => session.clear_folder().await,
            Err(err) => Err(err),
        };
        if let Err(err) = cleared {
            self.shared.log.line(format_args!("session {id}: {err:#}"));
        }
    }

    pub async fn sweep_worktrees(&self, terminals: &Terminals) {
        for summary in self.summaries().await {
            let id = &summary.session.id;
            if summary.is_clearable() && terminals.list(id).is_empty() {
                self.clear_folder(id).await;
            }
        }
        let used = self.folders().await;
        for worktree in subfolders(&self.worktrees, 2).await {
            if git::is_taken_away(&worktree) {
                let _ = tokio::fs::remove_dir_all(&worktree).await;
                continue;
            }
            if used.iter().any(|folder| folder.starts_with(&worktree))
                || !is_settled(&worktree).await
            {
                continue;
            }
            let branch = git::branch(&worktree).await;
            let _ = git::remove_worktree(&worktree, branch.as_deref()).await;
        }
    }

    async fn remove_worktree(&self, summary: &Summary) -> Option<String> {
        let folder = &summary.folder;
        let branch = summary.session.worktree_branch.as_deref()?;
        if summary.cleared.is_some() {
            let project = summary.session.project.as_deref()?;
            let repository = self.shared.projects.folder(project).ok()?;
            let _ = git::remove_spare_branch(&repository, branch).await;
            return None;
        }
        if !folder.starts_with(&self.worktrees) || !folder.exists() {
            return None;
        }
        match git::remove_worktree(folder, Some(branch)).await {
            Ok(true) => None,
            Ok(false) => Some(folder.display().to_string()),
            Err(err) => {
                self.shared.log.line(format_args!(
                    "failed to remove the worktree {}: {err:#}",
                    folder.display()
                ));
                Some(folder.display().to_string())
            }
        }
    }

    pub async fn remove_project(&self, id: &str) -> Result<()> {
        let is_used = self
            .shared
            .list
            .borrow()
            .iter()
            .any(|session| session.project.as_deref() == Some(id));
        if is_used {
            bail!("delete the project's sessions first, including archived ones");
        }
        self.shared.projects.remove(id).await
    }

    pub fn request_pull_request_check(&self) {
        self.shared.pull_request_check.notify_one();
    }

    pub async fn pull_request_check_requested(&self) {
        self.shared.pull_request_check.notified().await;
    }

    pub async fn tracked(&self) -> HashMap<String, Vec<Tracked>> {
        let mut projects: HashMap<String, Vec<Tracked>> = HashMap::new();
        for summary in self.summaries().await {
            let Some(project) = summary.session.project.clone() else {
                continue;
            };
            if summary.session.is_archived {
                continue;
            }
            let branch = branch_of(&summary).await;
            let pull_request = summary.session.pull_request;
            projects.entry(project).or_default().push(Tracked {
                session: summary.session.id,
                branch,
                known: pull_request.map(|pull_request| pull_request.number),
            });
        }
        projects
    }

    pub async fn set_pull_request(&self, id: &str, pull_request: PullRequest) {
        let mut known = self.known.lock().await;
        match known.get_mut(id) {
            Some(Known::Live(session)) => {
                let session = Arc::clone(session);
                drop(known);
                session.set_pull_request(pull_request).await;
            }
            Some(Known::Saved(summary)) => {
                if summary.session.pull_request.as_ref() == Some(&pull_request) {
                    return;
                }
                summary.session.pull_request = Some(pull_request);
                summary.settle_archive_suggestion();
                self.shared.publish(&summary.session);
                if let Err(err) = Store::new(&self.shared.root, id).save(summary).await {
                    self.shared.log.line(format_args!("session {id}: {err:#}"));
                }
            }
            None => {}
        }
    }

    async fn folders(&self) -> Vec<PathBuf> {
        let summaries = self.summaries().await;
        summaries
            .into_iter()
            .map(|summary| summary.folder)
            .collect()
    }

    async fn summaries(&self) -> Vec<Summary> {
        let mut summaries = Vec::new();
        let mut live = Vec::new();
        let known = self.known.lock().await;
        for entry in known.values() {
            match entry {
                Known::Saved(summary) => summaries.push(Summary::clone(summary)),
                Known::Live(session) => live.push(Arc::clone(session)),
            }
        }
        drop(known);
        for session in live {
            summaries.push(session.summary().await);
        }
        summaries
    }

    pub async fn close(&self) {
        let mut closing = JoinSet::new();
        for (_, known) in self.known.lock().await.drain() {
            if let Known::Live(session) = known {
                closing.spawn(async move { session.close().await });
            }
        }
        closing.join_all().await;
    }

    async fn place(
        &self,
        project: Option<&str>,
        checkout: &Checkout,
        title: &str,
    ) -> Result<Place> {
        let folder = match project {
            Some(project) => self.shared.projects.folder(project)?,
            None if *checkout == Checkout::Current => projects::home()?,
            None => bail!("choose a project first"),
        };
        match checkout {
            Checkout::Current => {}
            Checkout::Branch { name } => {
                if git::branch(&folder).await.as_ref() != Some(name) {
                    git::switch(&folder, name).await?;
                    self.shared.projects.refresh().await;
                }
            }
            Checkout::Worktree => {
                let name = folder.file_name().unwrap_or(folder.as_os_str());
                let worktrees = self.worktrees.join(Path::new(name));
                let taken = self.folders().await;
                let worktree = git::add_worktree(&folder, &worktrees, title, &taken).await?;
                return Ok(Place {
                    folder: worktree.folder,
                    worktree_branch: Some(worktree.branch),
                });
            }
        }
        Ok(Place {
            folder,
            worktree_branch: None,
        })
    }
}

fn merge_limits(known: &mut Vec<AgentLimits>, agent: Agent, news: Vec<UsageLimit>) -> bool {
    let before = known.clone();
    let position = known
        .iter()
        .position(|limits| limits.agent == agent)
        .unwrap_or_else(|| {
            let limits = Vec::new();
            known.push(AgentLimits { agent, limits });
            known.len() - 1
        });
    let limits = &mut known[position].limits;
    for limit in news {
        limits.retain(|known| known.window_mins != limit.window_mins);
        limits.push(limit);
    }
    limits.sort_by_key(|limit| limit.window_mins);
    known.retain(|limits| !limits.limits.is_empty());
    *known != before
}

async fn branch_of(summary: &Summary) -> Option<String> {
    let has_own_folder = summary.session.worktree_branch.is_some();
    if has_own_folder || summary.session.status == SessionStatus::Working {
        git::branch(&summary.folder).await
    } else {
        summary.last_branch.clone()
    }
}

async fn subfolders(root: &Path, depth: usize) -> Vec<PathBuf> {
    let mut level = vec![root.to_path_buf()];
    for _ in 0..depth {
        let mut next = Vec::new();
        for folder in level {
            let Ok(mut entries) = tokio::fs::read_dir(&folder).await else {
                continue;
            };
            while let Ok(Some(entry)) = entries.next_entry().await {
                if entry.file_type().await.is_ok_and(|kind| kind.is_dir()) {
                    next.push(entry.path());
                }
            }
        }
        level = next;
    }
    level
}

async fn is_settled(folder: &Path) -> bool {
    let modified = tokio::fs::metadata(folder)
        .await
        .and_then(|metadata| metadata.modified());
    modified.is_ok_and(|modified| modified.elapsed().is_ok_and(|age| age > SETTLED_AFTER))
}

fn title_of(draft: &Draft) -> String {
    let first_line = draft.text.trim().lines().next();
    let name = draft
        .attachments
        .first()
        .map(|attachment| attachment.name.as_str());
    shortened(
        first_line.or(name).unwrap_or("New session"),
        TITLE_MAX_CHARS,
    )
}

#[cfg(test)]
mod tests {
    use std::time::Duration;

    use tokio::sync::mpsc;

    use mino_proto::{
        Action, Agent, ChangeTotals, EndedTask, Entry, EntryBody, Latest, ModelChoice, Outcome,
        PullRequestState, Question, SessionsSendParams, Step, StepStatus, TailscaleStatus,
        TranscriptEvent, UndoPreview, UndoScope, UploadsAddParams,
    };

    use super::*;
    use crate::daemon::agent::{
        AgentProcess, Catalog, Delegation, ImageFile, Input, Launch, Output, Resume, RunningTask,
        ToolCall,
    };
    use crate::daemon::stored;
    use crate::daemon::tailscale::BoxFuture;
    use crate::daemon::terminals::Shell;
    use crate::daemon::tests::scratch_dir;
    use crate::daemon::uploads::tests::PNG;

    const TIMEOUT: Duration = Duration::from_secs(10);

    #[derive(Debug)]
    struct FakeAgents {
        launched: mpsc::UnboundedSender<FakeAgent>,
    }

    #[derive(Debug)]
    struct FakeAgent {
        launch: Launch,
        input: mpsc::UnboundedReceiver<Input>,
        output: mpsc::Sender<Output>,
    }

    impl Agents for FakeAgents {
        fn launch(&self, launch: Launch) -> BoxFuture<'_, Result<AgentProcess>> {
            let (input, inputs) = mpsc::unbounded_channel();
            let (outputs, output) = mpsc::channel(16);
            let launched = self.launched.send(FakeAgent {
                launch,
                input: inputs,
                output: outputs,
            });
            Box::pin(async move {
                launched.context("no test is listening")?;
                Ok(AgentProcess {
                    input,
                    output,
                    task: tokio::spawn(async {}),
                })
            })
        }

        fn catalog(&self, _agent: Agent, _folder: PathBuf) -> BoxFuture<'_, Result<Catalog>> {
            Box::pin(async { Ok(Catalog::default()) })
        }
    }

    impl FakeAgent {
        async fn receive(&mut self) -> Input {
            tokio::time::timeout(TIMEOUT, self.input.recv())
                .await
                .unwrap()
                .unwrap()
        }

        async fn message(&mut self) -> (u64, String) {
            match self.receive().await {
                Input::Message(message) => (message.id, message.text),
                other => panic!("expected a message, got {other:?}"),
            }
        }

        async fn emit(&self, output: Output) {
            self.output.send(output).await.unwrap();
        }

        async fn say(&self, text: &str) {
            let (item, text) = (text.to_owned(), text.to_owned());
            self.emit(Output::Said { item, text }).await;
        }

        async fn ask(&self, text: &str) {
            let question = Question {
                text: text.into(),
                options: Vec::new(),
                is_multiple: false,
            };
            self.emit(Output::Asked {
                item: "q".into(),
                questions: vec![question],
            })
            .await;
        }

        async fn suggest_archive(&mut self) {
            self.call(ToolCall::SuggestArchive {}).await.unwrap();
        }

        async fn call(&mut self, call: ToolCall) -> Result<String, String> {
            let id = "call".into();
            self.emit(Output::Called { id, call }).await;
            let Input::Return { id, result } = self.receive().await else {
                panic!("expected the result of the call");
            };
            assert_eq!(id, "call");
            result
        }

        async fn show(&mut self, path: PathBuf) -> Result<String, String> {
            let caption = "Home".into();
            let images = vec![ImageFile { path, caption }];
            self.call(ToolCall::ShowImages { images }).await
        }

        async fn finish(&self) {
            let outcome = Outcome::Done;
            self.emit(Output::Finished { outcome }).await;
        }
    }

    #[derive(Debug)]
    struct Harness {
        sessions: Sessions,
        agents: mpsc::UnboundedReceiver<FakeAgent>,
        root: PathBuf,
    }

    impl Harness {
        async fn new(root: PathBuf) -> Self {
            let (launched, agents) = mpsc::unbounded_channel();
            let saved = load_all(&root.join("sessions")).await.unwrap();
            let projects_file = root.join("projects.json");
            let projects = stored::load(&projects_file).await.unwrap();
            let shared = Shared {
                root: root.join("sessions"),
                agents: Arc::new(FakeAgents { launched }),
                projects: Arc::new(Projects::new(projects_file, projects)),
                uploads: Arc::new(Uploads::new(root.join("uploads"))),
                log: Log::stderr(),
                pull_request_check: Notify::new(),
                list: watch::Sender::default(),
                status: watch::Sender::new(status()),
            };
            Self {
                sessions: Sessions::new(shared, root.join("worktrees"), saved),
                agents,
                root,
            }
        }

        async fn start(&mut self, text: &str) -> (Session, FakeAgent) {
            let params = SessionsStartParams {
                key: None,
                project: None,
                checkout: Checkout::Current,
                choice: ModelChoice {
                    agent: Agent::Claude,
                    model: "opus".into(),
                    effort: None,
                },
                draft: draft(text),
            };
            let session = self.sessions.start(params).await.unwrap();
            let mut agent = self.agent().await;
            agent.message().await;
            (session, agent)
        }

        async fn start_worktree(&mut self, project: &str, text: &str) -> (Session, FakeAgent) {
            self.start_in(project, Checkout::Worktree, text).await
        }

        async fn start_in(
            &mut self,
            project: &str,
            checkout: Checkout,
            text: &str,
        ) -> (Session, FakeAgent) {
            let params = SessionsStartParams {
                key: None,
                project: Some(project.into()),
                checkout,
                choice: ModelChoice {
                    agent: Agent::Claude,
                    model: "opus".into(),
                    effort: None,
                },
                draft: draft(text),
            };
            let session = self.sessions.start(params).await.unwrap();
            let mut agent = self.agent().await;
            agent.message().await;
            (session, agent)
        }

        async fn agent(&mut self) -> FakeAgent {
            tokio::time::timeout(TIMEOUT, self.agents.recv())
                .await
                .unwrap()
                .unwrap()
        }

        async fn until(&self, id: &str, is_met: impl Fn(&Session) -> bool) -> Session {
            let mut list = self.sessions.subscribe();
            let found = list.wait_for(|list| {
                list.iter()
                    .any(|session| session.id == id && is_met(session))
            });
            let list = tokio::time::timeout(TIMEOUT, found).await.unwrap().unwrap();
            list.iter()
                .find(|session| session.id == id)
                .cloned()
                .unwrap()
        }

        async fn texts(&self, id: &str) -> Vec<String> {
            let session = self.sessions.get(id).await.unwrap();
            texts(&session.subscribe().await.0)
        }
    }

    fn status() -> Status {
        Status {
            version: "0".into(),
            pid: 1,
            started_at_secs: 0,
            clients: 0,
            tailscale: TailscaleStatus::default(),
            is_isolated: true,
            limits: Vec::new(),
        }
    }

    fn draft(text: &str) -> Draft {
        Draft {
            text: text.into(),
            attachments: Vec::new(),
        }
    }

    fn texts(snapshot: &TranscriptEvent) -> Vec<String> {
        let TranscriptEvent::Snapshot { entries, .. } = snapshot else {
            panic!("expected a snapshot");
        };
        entries
            .iter()
            .map(|Entry { body, .. }| match body {
                EntryBody::Message { draft, .. } => format!("me:{}", draft.text),
                EntryBody::Text { text } => text.clone(),
                EntryBody::Images { images } => format!("image:{}", images[0].caption),
                EntryBody::Step { step } => step.target.clone(),
                EntryBody::Question { answers, .. } => format!("answers:{}", answers.join("|")),
            })
            .collect()
    }

    async fn send(session: &Arc<LiveSession>, text: &str) {
        session
            .send(draft(text), "opus".into(), None, SendDelivery::Steer)
            .await
            .unwrap();
    }

    fn is_idle(session: &Session) -> bool {
        session.status == SessionStatus::Idle
    }

    #[tokio::test]
    async fn a_conversation_survives_a_restart() {
        let mut harness = Harness::new(scratch_dir()).await;
        let (started, agent) = harness.start("Fix the total\nplease").await;
        assert_eq!(started.status, SessionStatus::Working);
        assert_eq!(started.title, "Fix the total");
        agent
            .emit(Output::Started {
                id: "native".into(),
            })
            .await;
        agent.say("Fixed").await;
        agent.finish().await;
        let ended = harness.until(&started.id, is_idle).await;
        assert!(ended.is_unread);

        let mut reopened = Harness::new(harness.root.clone()).await;
        assert_eq!(*reopened.sessions.subscribe().borrow(), [ended]);
        assert_eq!(
            reopened.texts(&started.id).await,
            ["me:Fix the total\nplease", "Fixed"]
        );
        let session = reopened.sessions.get(&started.id).await.unwrap();
        send(&session, "Thanks").await;
        let resume = reopened.agent().await.launch.resume.unwrap();
        assert_eq!(resume.id, "native");
    }

    #[tokio::test]
    async fn work_cut_off_by_a_restart_is_stopped() {
        let mut harness = Harness::new(scratch_dir()).await;
        let (started, agent) = harness.start("Start").await;
        agent.say("Working on it").await;
        let working = |session: &Session| session.status == SessionStatus::Working;
        harness.until(&started.id, working).await;

        let reopened = Harness::new(harness.root.clone()).await;
        let session = reopened.until(&started.id, is_idle).await;
        assert_eq!(session.working_since_ms, None);
        let (snapshot, _) = reopened
            .sessions
            .get(&started.id)
            .await
            .unwrap()
            .subscribe()
            .await;
        let TranscriptEvent::Snapshot { turns, .. } = snapshot else {
            panic!("expected a snapshot");
        };
        assert_eq!(turns[0].end.as_ref().unwrap().outcome, Outcome::Stopped);
    }

    #[tokio::test]
    async fn messages_during_work_reach_the_same_agent() {
        let mut harness = Harness::new(scratch_dir()).await;
        let (started, mut agent) = harness.start("Start").await;
        let session = harness.sessions.get(&started.id).await.unwrap();
        send(&session, "Also this").await;
        let (message, text) = agent.message().await;
        assert_eq!(text, "Also this");
        agent.say("First").await;
        agent.emit(Output::Read { message }).await;
        agent.finish().await;
        harness.until(&started.id, is_idle).await;
        assert_eq!(
            harness.texts(&started.id).await,
            ["me:Start", "First", "me:Also this"]
        );
    }

    fn background_step(item: &str) -> Output {
        Output::Stepped {
            item: item.into(),
            step: Step {
                action: Action::Run,
                target: "bun run dev".into(),
                status: StepStatus::Running,
                added: 0,
                removed: 0,
                subagent: None,
                is_background: true,
            },
            detail: String::new(),
        }
    }

    #[tokio::test]
    async fn background_tasks_are_listed_read_and_ended_with_the_agent() {
        let mut harness = Harness::new(scratch_dir()).await;
        let (started, mut agent) = harness.start("Start the server").await;
        agent.emit(background_step("server")).await;
        let task = RunningTask {
            id: "task".into(),
            item: Some("server".into()),
            title: "bun run dev".into(),
            started_at_ms: 1,
        };
        agent.emit(Output::Background { tasks: vec![task] }).await;
        agent.finish().await;
        let is_waiting = |session: &Session| is_idle(session) && !session.background.is_empty();
        let listed = harness.until(&started.id, is_waiting).await;
        let entry = listed.background[0].entry.unwrap();

        let session = harness.sessions.get(&started.id).await.unwrap();
        let (output, ()) = tokio::join!(session.step(None, entry), async {
            let Input::Peek(peek) = agent.receive().await else {
                panic!("expected a peek");
            };
            assert_eq!(peek.task, "task");
            peek.reply.send("ready".into()).await.unwrap();
        });
        assert_eq!(output.unwrap(), "ready");

        session.stop_task("task").await.unwrap();
        assert!(matches!(agent.receive().await, Input::StopTask { task } if task == "task"));

        let error = String::new();
        agent.emit(Output::Exited { error }).await;
        let is_clear = |session: &Session| session.background.is_empty();
        harness.until(&started.id, is_clear).await;
        let (snapshot, _) = session.subscribe().await;
        let TranscriptEvent::Snapshot { entries, .. } = snapshot else {
            panic!("expected a snapshot");
        };
        assert!(entries.iter().any(|entry| matches!(
            &entry.body,
            EntryBody::Step { step } if step.status == StepStatus::Stopped
        )));
    }

    #[test]
    fn limits_replace_only_the_same_window_of_the_same_agent() {
        let limit = |window_mins, used_percent| UsageLimit {
            window_mins,
            used_percent,
            resets_at_ms: None,
        };
        let mut known = Vec::new();
        assert!(!merge_limits(&mut known, Agent::Claude, Vec::new()));
        assert!(merge_limits(
            &mut known,
            Agent::Claude,
            vec![limit(10_080, 16)]
        ));
        assert!(merge_limits(
            &mut known,
            Agent::Claude,
            vec![limit(300, 40)]
        ));
        assert!(merge_limits(&mut known, Agent::Codex, vec![limit(300, 5)]));
        assert!(merge_limits(
            &mut known,
            Agent::Claude,
            vec![limit(300, 41)]
        ));
        assert!(!merge_limits(
            &mut known,
            Agent::Claude,
            vec![limit(300, 41)]
        ));
        assert_eq!(known[0].limits, [limit(300, 41), limit(10_080, 16)]);
        assert_eq!(known[1].limits, [limit(300, 5)]);
    }

    #[tokio::test]
    async fn a_repeated_request_is_carried_out_once() {
        let mut harness = Harness::new(scratch_dir()).await;
        let params = SessionsStartParams {
            key: Some("start".into()),
            project: None,
            checkout: Checkout::Current,
            choice: ModelChoice {
                agent: Agent::Claude,
                model: "opus".into(),
                effort: None,
            },
            draft: draft("Start"),
        };
        let first = harness.sessions.start_once(params.clone()).await.unwrap();
        let again = harness.sessions.start_once(params).await.unwrap();
        assert_eq!(first.id, again.id);
        assert_eq!(harness.sessions.subscribe().borrow().len(), 1);

        let mut agent = harness.agent().await;
        agent.message().await;
        let session = harness.sessions.get(&first.id).await.unwrap();
        for _ in 0..2 {
            let params = SessionsSendParams {
                id: first.id.clone(),
                key: Some("send".into()),
                model: "opus".into(),
                effort: None,
                delivery: SendDelivery::Steer,
                draft: draft("Once"),
            };
            session.send_once(params).await.unwrap();
        }
        assert_eq!(harness.texts(&first.id).await, ["me:Start", "me:Once"]);
    }

    #[tokio::test]
    async fn the_list_tells_what_each_session_waits_for() {
        let mut harness = Harness::new(scratch_dir()).await;
        let (started, agent) = harness.start("Start").await;
        agent.say("Fixed").await;
        agent.finish().await;
        let ended = harness.until(&started.id, is_idle).await;
        let reply = Latest::Reply {
            text: "Fixed".into(),
            changes: ChangeTotals::default(),
        };
        assert_eq!(ended.latest, Some(reply.clone()));

        let file = harness.root.join("sessions").join(&started.id);
        let file = file.join("session.json");
        let mut saved: serde_json::Value =
            serde_json::from_slice(&std::fs::read(&file).unwrap()).unwrap();
        saved.as_object_mut().unwrap().remove("latest");
        std::fs::write(&file, saved.to_string()).unwrap();
        let reopened = Harness::new(harness.root.clone()).await;
        let listed = reopened.sessions.subscribe().borrow().clone();
        assert_eq!(listed[0].latest, Some(reply));

        let session = harness.sessions.get(&started.id).await.unwrap();
        session.mark_read().await;
        assert_eq!(session.session().await.latest, None);
    }

    #[tokio::test]
    async fn stopping_returns_what_the_agent_has_not_read() {
        let mut harness = Harness::new(scratch_dir()).await;
        let (started, mut agent) = harness.start("Start").await;
        let session = harness.sessions.get(&started.id).await.unwrap();
        send(&session, "Not yet").await;
        agent.message().await;
        assert_eq!(session.stop().await.text, "Not yet");
        assert!(matches!(agent.receive().await, Input::Stop));
        let outcome = Outcome::Stopped;
        agent.emit(Output::Finished { outcome }).await;
        let stopped = harness.until(&started.id, is_idle).await;
        assert!(!stopped.is_unread);
        assert_eq!(harness.texts(&started.id).await, ["me:Start"]);
    }

    #[tokio::test]
    async fn questions_wait_for_an_answer() {
        let mut harness = Harness::new(scratch_dir()).await;
        let (started, mut agent) = harness.start("Start").await;
        agent.ask("Which size?").await;
        let asked = |session: &Session| session.status == SessionStatus::Question;
        assert!(harness.until(&started.id, asked).await.is_unread);
        let session = harness.sessions.get(&started.id).await.unwrap();
        session.answer(2, vec!["Large".into()]).await.unwrap();
        assert!(!session.session().await.is_unread);
        let Input::Answer(answer) = agent.receive().await else {
            panic!("expected an answer");
        };
        assert_eq!(
            (answer.item.as_str(), answer.answers),
            ("q", vec!["Large".to_owned()])
        );
        assert_eq!(
            harness.texts(&started.id).await,
            ["me:Start", "answers:Large"]
        );
    }

    #[tokio::test]
    async fn messages_behind_a_question_survive_a_restart() {
        let mut harness = Harness::new(scratch_dir()).await;
        let (started, mut agent) = harness.start("Start").await;
        let session = harness.sessions.get(&started.id).await.unwrap();
        send(&session, "Also this").await;
        agent.message().await;
        agent.ask("Which size?").await;
        let asked = |session: &Session| session.status == SessionStatus::Question;
        harness.until(&started.id, asked).await;

        let mut reopened = Harness::new(harness.root.clone()).await;
        let session = reopened.sessions.get(&started.id).await.unwrap();
        session.answer(3, vec!["Large".into()]).await.unwrap();
        let mut agent = reopened.agent().await;
        assert!(matches!(agent.receive().await, Input::Answer(_)));
        assert_eq!(agent.message().await.1, "Also this");
    }

    #[tokio::test]
    async fn messages_an_agent_never_read_go_to_the_next_one() {
        let mut harness = Harness::new(scratch_dir()).await;
        let (started, mut agent) = harness.start("Start").await;
        let session = harness.sessions.get(&started.id).await.unwrap();
        send(&session, "Also this").await;
        agent.message().await;
        let outcome = Outcome::Failed {
            message: "out of credits".into(),
        };
        agent.emit(Output::Finished { outcome }).await;
        let failed = |session: &Session| session.status == SessionStatus::Failed;
        harness.until(&started.id, failed).await;
        send(&session, "Try again").await;
        let mut agent = harness.agent().await;
        for expected in ["Also this", "Try again"] {
            let (message, text) = agent.message().await;
            assert_eq!(text, expected);
            agent.emit(Output::Read { message }).await;
        }
        agent.finish().await;
        harness.until(&started.id, is_idle).await;
        assert_eq!(
            harness.texts(&started.id).await,
            ["me:Start", "me:Also this", "me:Try again"]
        );
    }

    #[test]
    fn long_titles_end_at_a_word() {
        let text = "word ".repeat(40);
        assert_eq!(title_of(&draft(&text)), "word ".repeat(16).trim_end());
        assert_eq!(title_of(&draft(&"가".repeat(100))), "가".repeat(80));
    }

    #[tokio::test]
    async fn a_given_name_outlives_the_agents_titles() {
        let mut harness = Harness::new(scratch_dir()).await;
        let (started, agent) = harness.start("Fix the total").await;
        let renamed = harness.sessions.rename(&started.id, " Cart \nmore").await;
        renamed.unwrap();
        let title = "Fixing totals".into();
        agent.emit(Output::Titled { title }).await;
        agent.finish().await;
        let ended = harness.until(&started.id, is_idle).await;
        assert_eq!(ended.title, "Cart");
        assert!(harness.sessions.rename(&started.id, "  ").await.is_err());

        let mut reopened = Harness::new(harness.root.clone()).await;
        let session = reopened.sessions.get(&started.id).await.unwrap();
        send(&session, "Thanks").await;
        let agent = reopened.agent().await;
        let title = "Saying thanks".into();
        agent.emit(Output::Titled { title }).await;
        agent.finish().await;
        let ended = reopened.until(&started.id, is_idle).await;
        assert_eq!(ended.title, "Cart");
    }

    #[tokio::test]
    async fn a_deleted_session_leaves_nothing_behind() {
        let mut harness = Harness::new(scratch_dir()).await;
        let uploads = Arc::clone(&harness.sessions.shared.uploads);
        let params = UploadsAddParams {
            name: "notes.txt".into(),
            media_type: "text/plain".into(),
            data: String::new(),
        };
        let attachment = uploads.add(params).await.unwrap();
        let (started, _agent) = harness.start("Look at this").await;
        let session = harness.sessions.get(&started.id).await.unwrap();
        let with_file = Draft {
            text: "And this".into(),
            attachments: vec![attachment.clone()],
        };
        session
            .send(with_file, "opus".into(), None, SendDelivery::Steer)
            .await
            .unwrap();

        harness.sessions.delete(&started.id).await.unwrap();
        assert!(harness.sessions.subscribe().borrow().is_empty());
        assert!(harness.sessions.get(&started.id).await.is_err());
        assert!(uploads.attach(&attachment).await.is_err());
        let late = session
            .send(draft("Late"), "opus".into(), None, SendDelivery::Steer)
            .await;
        assert!(late.is_err());
        session.mark_read().await;
        session.stop().await;
        assert!(!harness.root.join("sessions").join(&started.id).exists());
        let reopened = Harness::new(harness.root.clone()).await;
        assert!(reopened.sessions.subscribe().borrow().is_empty());
    }

    #[tokio::test]
    async fn shown_images_last_until_their_turn_is_undone_or_the_session_deleted() {
        let mut harness = Harness::new(scratch_dir()).await;
        let file = harness.root.join("home.png");
        std::fs::write(&file, PNG).unwrap();
        let (started, mut agent) = harness.start("Draw it").await;
        assert!(agent.show(file.clone()).await.is_ok());
        let missing = agent.show(harness.root.join("missing.png")).await;
        assert!(missing.unwrap_err().contains("missing.png"));
        agent.say("Drawn").await;
        agent.finish().await;
        harness.until(&started.id, is_idle).await;
        let session = harness.sessions.get(&started.id).await.unwrap();
        send(&session, "Again").await;
        agent.message().await;
        agent.show(file).await.unwrap();
        agent.finish().await;
        harness.until(&started.id, is_idle).await;
        assert_eq!(
            harness.texts(&started.id).await,
            [
                "me:Draw it",
                "image:Home",
                "Drawn",
                "me:Again",
                "image:Home"
            ]
        );

        let store = Store::new(&harness.root.join("sessions"), &started.id);
        let shown = store.uploads().await.unwrap();
        let uploads = Arc::clone(&harness.sessions.shared.uploads);
        session.undo(2, UndoScope::Messages).await.unwrap();
        assert!(uploads.read(&shown[0]).await.is_ok());
        assert!(uploads.read(&shown[1]).await.is_err());
        harness.sessions.delete(&started.id).await.unwrap();
        assert!(uploads.read(&shown[0]).await.is_err());
    }

    #[tokio::test]
    async fn deleting_a_session_clears_its_worktree_unless_work_would_be_lost() {
        let mut harness = Harness::new(scratch_dir()).await;
        let repository = git::tests::repository().await;
        let projects = Arc::clone(&harness.sessions.shared.projects);
        let project = projects
            .add(&repository.display().to_string())
            .await
            .unwrap();
        let (clean, _clean_agent) = harness.start_worktree(&project.id, "Tidy up").await;
        let (edited, _edited_agent) = harness.start_worktree(&project.id, "Edit").await;
        let clean_folder = harness
            .sessions
            .get(&clean.id)
            .await
            .unwrap()
            .folder()
            .await
            .unwrap();
        let edited_folder = harness
            .sessions
            .get(&edited.id)
            .await
            .unwrap()
            .folder()
            .await
            .unwrap();
        std::fs::write(edited_folder.join("a.txt"), "changed\n").unwrap();

        let cleared = harness.sessions.delete(&clean.id).await.unwrap();
        let kept = harness.sessions.delete(&edited.id).await.unwrap();
        assert_eq!(cleared.kept_worktree, None);
        assert!(!clean_folder.exists());
        assert_eq!(
            kept.kept_worktree,
            Some(edited_folder.display().to_string())
        );
        assert!(edited_folder.join("a.txt").is_file());
    }

    #[tokio::test]
    async fn an_archived_session_gives_up_its_worktree_until_it_is_needed() {
        let mut harness = Harness::new(scratch_dir()).await;
        let (started, mut agent, folder) = project_session(&mut harness).await;
        agent_turn(&mut harness, &started.id, &mut agent, |folder| {
            std::fs::write(folder.join("a.txt"), "agent\n").unwrap();
        })
        .await;
        git::tests::commit(&folder).await;
        let session = harness.sessions.get(&started.id).await.unwrap();
        harness.sessions.clear_folder(&started.id).await;
        assert!(folder.exists());

        session.archive().await;
        harness.sessions.clear_folder(&started.id).await;
        assert!(!folder.exists());
        let reopened = Harness::new(harness.root.clone()).await;
        let session = reopened.sessions.get(&started.id).await.unwrap();
        assert_eq!(session.changes(2).await.unwrap()[0].change.path, "a.txt");
        assert_eq!(session.uncommitted().await.unwrap(), []);
        assert!(session.readable_folder().await.unwrap().exists());
        assert!(!folder.exists());

        session.unarchive().await.unwrap();
        assert_eq!(read(&folder, "a.txt"), "agent\n");
    }

    #[tokio::test]
    async fn a_message_to_an_archived_session_brings_its_worktree_back() {
        let mut harness = Harness::new(scratch_dir()).await;
        let (started, _agent, folder) = project_session(&mut harness).await;
        let session = harness.sessions.get(&started.id).await.unwrap();
        session.archive().await;
        harness.sessions.clear_folder(&started.id).await;
        assert!(!folder.exists());

        send(&session, "One more thing").await;
        assert_eq!(harness.agent().await.launch.folder, folder);
        assert!(folder.join("a.txt").is_file());
        harness.sessions.clear_folder(&started.id).await;
        assert!(folder.exists());
    }

    #[tokio::test]
    async fn sweeping_clears_the_worktrees_of_archived_sessions() {
        let mut harness = Harness::new(scratch_dir()).await;
        let (started, _agent, folder) = project_session(&mut harness).await;
        let project = started.project.clone().unwrap();
        let (_open, _open_agent) = harness.start_worktree(&project, "Open").await;
        let session = harness.sessions.get(&started.id).await.unwrap();
        session.archive().await;
        let leftover = folder.with_file_name(".removed-1");
        std::fs::create_dir(&leftover).unwrap();

        let reopened = Harness::new(harness.root.clone()).await;
        let terminals = Terminals::new(Shell::Login);
        reopened.sessions.sweep_worktrees(&terminals).await;
        assert!(!folder.exists());
        assert!(!leftover.exists());
        assert!(folder.with_file_name("open").exists());
    }

    #[tokio::test]
    async fn deleting_an_archived_session_removes_its_spare_branch() {
        let mut harness = Harness::new(scratch_dir()).await;
        let (started, _agent, _) = project_session(&mut harness).await;
        let project = started.project.clone().unwrap();
        let repository = harness.sessions.shared.projects.folder(&project).unwrap();
        let session = harness.sessions.get(&started.id).await.unwrap();
        session.archive().await;
        harness.sessions.clear_folder(&started.id).await;
        assert_eq!(git::branches(&repository).await.unwrap().len(), 2);

        let deleted = harness.sessions.delete(&started.id).await.unwrap();
        assert_eq!(deleted.kept_worktree, None);
        assert_eq!(git::branches(&repository).await.unwrap(), ["main"]);
    }

    #[tokio::test]
    async fn a_project_is_removed_only_after_its_last_session() {
        let mut harness = Harness::new(scratch_dir()).await;
        let (started, _agent, folder) = project_session(&mut harness).await;
        let project = started.project.unwrap();
        let projects = Arc::clone(&harness.sessions.shared.projects);
        let session = harness.sessions.get(&started.id).await.unwrap();
        session.archive().await;
        assert!(harness.sessions.remove_project(&project).await.is_err());
        let repository = projects.folder(&project).unwrap();

        harness.sessions.delete(&started.id).await.unwrap();
        harness.sessions.remove_project(&project).await.unwrap();
        assert!(projects.folder(&project).is_err());
        assert!(repository.is_dir());
        assert!(!folder.exists());
        let file = harness.root.join("projects.json");
        let saved: Vec<projects::SavedProject> = stored::load(&file).await.unwrap();
        assert_eq!(saved.len(), 0);
    }

    #[tokio::test]
    async fn undo_rewinds_the_agent_and_returns_the_message() {
        let mut harness = Harness::new(scratch_dir()).await;
        let (started, mut agent) = harness.start("One").await;
        agent
            .emit(Output::Started {
                id: "native".into(),
            })
            .await;
        agent.emit(Output::Anchored { at: "a1".into() }).await;
        agent.finish().await;
        harness.until(&started.id, is_idle).await;
        let session = harness.sessions.get(&started.id).await.unwrap();
        send(&session, "Two").await;
        agent.message().await;
        agent.emit(Output::Anchored { at: "a2".into() }).await;
        agent.finish().await;
        harness.until(&started.id, is_idle).await;

        let draft = session.undo(2, UndoScope::Messages).await.unwrap();
        assert_eq!(draft.text, "Two");
        assert_eq!(harness.texts(&started.id).await, ["me:One"]);
        send(&session, "Two again").await;
        let resume = harness.agent().await.launch.resume;
        assert_eq!(
            resume,
            Some(Resume {
                id: "native".into(),
                rewind: Some("a1".into())
            })
        );
    }

    #[tokio::test]
    async fn an_agent_that_dies_fails_the_turn_and_comes_back() {
        let mut harness = Harness::new(scratch_dir()).await;
        let (started, agent) = harness.start("Start").await;
        agent
            .emit(Output::Exited {
                error: "out of memory".into(),
            })
            .await;
        drop(agent);
        let failed = |session: &Session| session.status == SessionStatus::Failed;
        harness.until(&started.id, failed).await;
        let session = harness.sessions.get(&started.id).await.unwrap();
        send(&session, "Try again").await;
        assert_eq!(harness.agent().await.message().await.1, "Try again");
    }

    #[tokio::test]
    async fn archive_pin_and_unread_persist_on_the_session() {
        let mut harness = Harness::new(scratch_dir()).await;
        let (started, agent) = harness.start("Triage me").await;
        agent.finish().await;
        harness.until(&started.id, is_idle).await;
        let session = harness.sessions.get(&started.id).await.unwrap();

        session.mark_read().await;
        assert!(!session.session().await.is_unread);
        session.mark_unread().await;
        assert!(session.session().await.is_unread);

        session.pin().await.unwrap();
        assert!(session.session().await.is_pinned);
        assert!(!session.session().await.is_archived);

        session.archive().await;
        assert!(session.session().await.is_archived);
        assert!(!session.session().await.is_pinned);

        session.unarchive().await.unwrap();
        assert!(!session.session().await.is_archived);
    }

    fn pull_request(number: u32, state: PullRequestState) -> PullRequest {
        PullRequest {
            number,
            url: format!("https://github.com/shop/web/pull/{number}"),
            state,
        }
    }

    fn is_suggested(session: &Session) -> bool {
        session.is_archive_suggested
    }

    #[tokio::test]
    async fn an_archive_suggestion_shows_once_the_turn_is_done() {
        let mut harness = Harness::new(scratch_dir()).await;
        let (started, mut agent) = harness.start("Fix it").await;
        let session = harness.sessions.get(&started.id).await.unwrap();
        agent.suggest_archive().await;
        agent
            .emit(Output::Titled {
                title: "Fix".into(),
            })
            .await;
        let working = harness.until(&started.id, |session| session.title == "Fix");
        assert!(!working.await.is_archive_suggested);
        agent.finish().await;
        harness.until(&started.id, is_suggested).await;

        send(&session, "One more thing").await;
        assert!(!session.session().await.is_archive_suggested);
        agent.message().await;
        agent.finish().await;
        let idle = harness.until(&started.id, is_idle).await;
        assert!(!idle.is_archive_suggested);
    }

    #[tokio::test]
    async fn a_message_sent_after_the_suggestion_withdraws_it() {
        let mut harness = Harness::new(scratch_dir()).await;
        let (started, mut agent) = harness.start("Fix it").await;
        let session = harness.sessions.get(&started.id).await.unwrap();
        agent.suggest_archive().await;
        agent
            .emit(Output::Titled {
                title: "Fix".into(),
            })
            .await;
        harness
            .until(&started.id, |session| session.title == "Fix")
            .await;
        send(&session, "Wait, also this").await;
        let (message, _) = agent.message().await;
        agent.emit(Output::Read { message }).await;
        agent.finish().await;
        let idle = harness.until(&started.id, is_idle).await;
        assert!(!idle.is_archive_suggested);
    }

    #[tokio::test]
    async fn waking_up_withdraws_the_archive_suggestion() {
        let mut harness = Harness::new(scratch_dir()).await;
        let (started, mut agent) = harness.start("Fix it").await;
        agent.suggest_archive().await;
        agent.finish().await;
        harness.until(&started.id, is_suggested).await;
        let by = EndedTask {
            title: "Build".into(),
            status: StepStatus::Failed,
        };
        agent.emit(Output::Woke { by }).await;
        harness
            .until(&started.id, |session| {
                session.status == SessionStatus::Working
            })
            .await;
        agent.finish().await;
        let idle = harness.until(&started.id, is_idle).await;
        assert!(!idle.is_archive_suggested);
    }

    #[tokio::test]
    async fn turns_that_do_not_finish_suggest_nothing() {
        for outcome in [
            Outcome::Stopped,
            Outcome::Failed {
                message: "overloaded".into(),
            },
        ] {
            let mut harness = Harness::new(scratch_dir()).await;
            let (started, mut agent) = harness.start("Fix it").await;
            agent.suggest_archive().await;
            agent.emit(Output::Finished { outcome }).await;
            let ended = |session: &Session| session.status != SessionStatus::Working;
            assert!(!harness.until(&started.id, ended).await.is_archive_suggested);
        }
    }

    #[tokio::test]
    async fn undoing_a_turn_withdraws_its_archive_suggestion() {
        let mut harness = Harness::new(scratch_dir()).await;
        let (started, mut agent) = harness.start("Fix it").await;
        agent.suggest_archive().await;
        agent.finish().await;
        harness.until(&started.id, is_suggested).await;
        let session = harness.sessions.get(&started.id).await.unwrap();
        session.undo(1, UndoScope::Messages).await.unwrap();
        assert!(!session.session().await.is_archive_suggested);
    }

    #[tokio::test]
    async fn archiving_hides_the_suggestion_and_unarchiving_brings_it_back() {
        let mut harness = Harness::new(scratch_dir()).await;
        let (started, mut agent) = harness.start("Fix it").await;
        agent.suggest_archive().await;
        agent.finish().await;
        harness.until(&started.id, is_suggested).await;
        let session = harness.sessions.get(&started.id).await.unwrap();
        session.archive().await;
        assert!(!session.session().await.is_archive_suggested);
        session.unarchive().await.unwrap();
        assert!(session.session().await.is_archive_suggested);
    }

    #[tokio::test]
    async fn an_archive_suggestion_waits_for_the_pull_request_even_across_a_restart() {
        let mut harness = Harness::new(scratch_dir()).await;
        let (started, mut agent, _) = project_session(&mut harness).await;
        let open = pull_request(7, PullRequestState::Open);
        harness.sessions.set_pull_request(&started.id, open).await;
        let session = harness.sessions.get(&started.id).await.unwrap();
        send(&session, "Ship it").await;
        agent.message().await;
        agent.suggest_archive().await;
        agent.finish().await;
        let idle = harness.until(&started.id, is_idle).await;
        assert!(!idle.is_archive_suggested);

        let reopened = Harness::new(harness.root.clone()).await;
        let merged = pull_request(7, PullRequestState::Merged);
        reopened
            .sessions
            .set_pull_request(&started.id, merged)
            .await;
        reopened.until(&started.id, is_suggested).await;
    }

    #[tokio::test]
    async fn pull_requests_are_kept_across_restarts() {
        let mut harness = Harness::new(scratch_dir()).await;
        let (started, _agent, _) = project_session(&mut harness).await;
        let open = pull_request(7, PullRequestState::Open);
        harness.sessions.set_pull_request(&started.id, open).await;

        let reopened = Harness::new(harness.root.clone()).await;
        let tracked = reopened.sessions.tracked().await;
        assert_eq!(tracked[&started.project.clone().unwrap()][0].known, Some(7));
        let merged = pull_request(7, PullRequestState::Merged);
        reopened
            .sessions
            .set_pull_request(&started.id, merged.clone())
            .await;

        let again = Harness::new(harness.root.clone()).await;
        let session = again.until(&started.id, is_idle).await;
        assert_eq!(session.pull_request, Some(merged));
        assert_eq!(
            session.updated_at_ms,
            harness.until(&started.id, is_idle).await.updated_at_ms
        );
    }

    #[tokio::test]
    async fn worktree_sessions_follow_the_branch_checked_out_now() {
        let mut harness = Harness::new(scratch_dir()).await;
        let (started, _agent, folder) = project_session(&mut harness).await;
        let project = started.project.unwrap();
        let branch = harness.sessions.tracked().await[&project][0].branch.clone();
        assert_eq!(branch, started.worktree_branch);

        git::tests::create_branch(&folder, "feature/total").await;
        let branch = harness.sessions.tracked().await[&project][0].branch.clone();
        assert_eq!(branch.as_deref(), Some("feature/total"));
    }

    #[tokio::test]
    async fn sessions_in_a_shared_folder_follow_the_branch_they_worked_on() {
        let mut harness = Harness::new(scratch_dir()).await;
        let repository = git::tests::repository().await;
        let projects = Arc::clone(&harness.sessions.shared.projects);
        let project = projects.add(&repository.display().to_string()).await;
        let project = project.unwrap().id;
        git::tests::create_branch(&repository, "fix/total").await;
        let (started, agent) = harness.start_in(&project, Checkout::Current, "Fix").await;
        agent.finish().await;
        harness.until(&started.id, is_idle).await;

        git::tests::create_branch(&repository, "someone/else").await;
        let branch = harness.sessions.tracked().await[&project][0].branch.clone();
        assert_eq!(branch.as_deref(), Some("fix/total"));
    }

    #[tokio::test]
    async fn archived_sessions_are_not_tracked() {
        let mut harness = Harness::new(scratch_dir()).await;
        let (started, _agent, _) = project_session(&mut harness).await;
        let session = harness.sessions.get(&started.id).await.unwrap();
        session.archive().await;
        assert!(harness.sessions.tracked().await.is_empty());
    }

    #[tokio::test]
    async fn queued_messages_can_be_edited_canceled_and_flushed_after_finish() {
        let mut harness = Harness::new(scratch_dir()).await;
        let (started, mut agent) = harness.start("First").await;
        let session = harness.sessions.get(&started.id).await.unwrap();

        session
            .send(draft("Second"), "opus".into(), None, SendDelivery::Queue)
            .await
            .unwrap();
        session
            .send(draft("Third"), "opus".into(), None, SendDelivery::Queue)
            .await
            .unwrap();
        let queued = session.session().await.queued;
        assert_eq!(queued.len(), 2);

        session
            .edit_queued(&queued[0].id, draft("Second edited"))
            .await
            .unwrap();
        session.cancel_queued(&queued[1].id).await.unwrap();
        assert_eq!(session.session().await.queued.len(), 1);
        assert_eq!(
            session.session().await.queued[0].draft.text,
            "Second edited"
        );

        agent.finish().await;
        assert_eq!(agent.message().await.1, "Second edited");
        assert_eq!(session.session().await.queued, Vec::new());
    }

    fn delegated(name: &str) -> Output {
        Output::Delegated {
            item: "t1".into(),
            delegation: Delegation {
                subagent: "a1".into(),
                name: name.into(),
                role: None,
                prompt: "Read them".into(),
            },
        }
    }

    fn inside(output: Output) -> Output {
        Output::Inside {
            subagent: "a1".into(),
            output: Box::new(output),
        }
    }

    fn ran(target: &str, status: StepStatus) -> Output {
        Output::Stepped {
            item: target.into(),
            step: Step {
                action: Action::Run,
                target: target.into(),
                status,
                added: 0,
                removed: 0,
                subagent: None,
                is_background: false,
            },
            detail: format!("$ {target}"),
        }
    }

    fn delegated_step(snapshot: &TranscriptEvent) -> Step {
        let TranscriptEvent::Snapshot { entries, .. } = snapshot else {
            panic!("expected a snapshot");
        };
        let step = entries.iter().find_map(|entry| match &entry.body {
            EntryBody::Step { step } if step.subagent.is_some() => Some(step.clone()),
            _ => None,
        });
        step.unwrap()
    }

    #[tokio::test]
    async fn subagents_keep_their_own_conversation_across_a_restart() {
        let root = scratch_dir();
        let mut harness = Harness::new(root.clone()).await;
        let (started, agent) = harness.start("Look around").await;
        agent.emit(delegated("Read the docs")).await;
        agent.emit(inside(ran("ls", StepStatus::Running))).await;
        let session = harness.sessions.get(&started.id).await.unwrap();
        harness
            .until(&started.id, |session| {
                matches!(&session.latest, Some(Latest::Step { step })
                    if step.subagent.as_ref().is_some_and(|subagent| subagent.doing.is_some()))
            })
            .await;
        let step = delegated_step(&session.subscribe().await.0);
        assert_eq!(step.status, StepStatus::Running);
        agent.emit(inside(ran("ls", StepStatus::Done))).await;
        agent
            .emit(inside(Output::Said {
                item: "s".into(),
                text: "All read".into(),
            }))
            .await;
        agent
            .emit(Output::Returned {
                subagent: "a1".into(),
                outcome: Outcome::Done,
            })
            .await;
        agent.finish().await;
        harness.until(&started.id, is_idle).await;

        let harness = Harness::new(root).await;
        let session = harness.sessions.get(&started.id).await.unwrap();
        let step = delegated_step(&session.subscribe().await.0);
        assert_eq!(step.target, "Read the docs");
        assert_eq!(step.status, StepStatus::Done);
        assert!(step.subagent.unwrap().ended_at_ms.is_some());
        let (inner, _) = session.subscribe_subagent("a1").await.unwrap();
        assert_eq!(texts(&inner), ["me:Read them", "ls", "All read"]);
        assert_eq!(session.step(Some("a1"), 2).await.unwrap(), "$ ls");
        assert!(session.subscribe_subagent("a2").await.is_err());
        assert!(session.subscribe_subagent("../a1").await.is_err());
    }

    #[tokio::test]
    async fn stopping_marks_running_subagents_as_stopped() {
        let mut harness = Harness::new(scratch_dir()).await;
        let (started, agent) = harness.start("Look around").await;
        agent.emit(delegated("Read the docs")).await;
        agent.emit(inside(ran("ls", StepStatus::Running))).await;
        let outcome = Outcome::Stopped;
        agent.emit(Output::Finished { outcome }).await;
        harness.until(&started.id, is_idle).await;
        let session = harness.sessions.get(&started.id).await.unwrap();
        let step = delegated_step(&session.subscribe().await.0);
        assert_eq!(step.status, StepStatus::Stopped);
        let (inner, _) = session.subscribe_subagent("a1").await.unwrap();
        let TranscriptEvent::Snapshot { turns, .. } = inner else {
            panic!("expected a snapshot");
        };
        assert_eq!(turns[0].end.as_ref().unwrap().outcome, Outcome::Stopped);
    }

    #[tokio::test]
    async fn commands_that_end_after_the_turn_do_not_open_a_new_one() {
        let mut harness = Harness::new(scratch_dir()).await;
        let (started, agent) = harness.start("Start the server").await;
        agent.emit(ran("serve", StepStatus::Running)).await;
        agent.finish().await;
        harness.until(&started.id, is_idle).await;
        agent.emit(ran("serve", StepStatus::Failed)).await;
        agent
            .emit(Output::Titled {
                title: "Served".into(),
            })
            .await;
        let session = harness
            .until(&started.id, |session| session.title == "Served")
            .await;
        assert_eq!(session.status, SessionStatus::Idle);
    }

    async fn agent_turn(
        harness: &mut Harness,
        id: &str,
        agent: &mut FakeAgent,
        work: impl FnOnce(&Path),
    ) {
        let session = harness.sessions.get(id).await.unwrap();
        send(&session, "Next").await;
        agent.message().await;
        work(&session.folder().await.unwrap());
        agent.finish().await;
        harness.until(id, is_idle).await;
    }

    async fn project_session(harness: &mut Harness) -> (Session, FakeAgent, PathBuf) {
        let repository = git::tests::repository().await;
        let projects = Arc::clone(&harness.sessions.shared.projects);
        let project = projects.add(&repository.display().to_string()).await;
        let (started, agent) = harness.start_worktree(&project.unwrap().id, "Undo").await;
        agent.finish().await;
        harness.until(&started.id, is_idle).await;
        let session = harness.sessions.get(&started.id).await.unwrap();
        let folder = session.folder().await.unwrap();
        (started, agent, folder)
    }

    fn read(folder: &Path, name: &str) -> String {
        std::fs::read_to_string(folder.join(name)).unwrap()
    }

    #[tokio::test]
    async fn undo_keeps_files_someone_edited_after_the_agent() {
        let mut harness = Harness::new(scratch_dir()).await;
        let (started, mut agent, folder) = project_session(&mut harness).await;
        agent_turn(&mut harness, &started.id, &mut agent, |folder| {
            std::fs::write(folder.join("a.txt"), "agent\n").unwrap();
            std::fs::write(folder.join("mine.txt"), "agent\n").unwrap();
            std::fs::write(folder.join("new.txt"), "agent\n").unwrap();
        })
        .await;
        std::fs::write(folder.join("mine.txt"), "agent\nand me\n").unwrap();
        std::fs::write(folder.join("other.txt"), "me\n").unwrap();

        let session = harness.sessions.get(&started.id).await.unwrap();
        let preview = session.preview_undo(2).await.unwrap();
        assert_eq!(preview.restored, ["a.txt", "new.txt"]);
        assert_eq!(preview.kept, ["mine.txt"]);

        session.undo(2, UndoScope::Everything).await.unwrap();
        assert_eq!(read(&folder, "a.txt"), "one\ntwo\n");
        assert_eq!(read(&folder, "mine.txt"), "agent\nand me\n");
        assert_eq!(read(&folder, "other.txt"), "me\n");
        assert!(!folder.join("new.txt").exists());
    }

    #[tokio::test]
    async fn undo_keeps_files_someone_edited_between_two_turns() {
        let mut harness = Harness::new(scratch_dir()).await;
        let (started, mut agent, folder) = project_session(&mut harness).await;
        agent_turn(&mut harness, &started.id, &mut agent, |folder| {
            std::fs::write(folder.join("a.txt"), "agent\n").unwrap();
        })
        .await;
        std::fs::write(folder.join("a.txt"), "agent\nme\n").unwrap();
        agent_turn(&mut harness, &started.id, &mut agent, |folder| {
            std::fs::write(folder.join("a.txt"), "agent\nme\nagent\n").unwrap();
        })
        .await;

        let session = harness.sessions.get(&started.id).await.unwrap();
        assert_eq!(session.preview_undo(2).await.unwrap().kept, ["a.txt"]);
        assert_eq!(session.preview_undo(3).await.unwrap().restored, ["a.txt"]);

        session.undo(3, UndoScope::Everything).await.unwrap();
        assert_eq!(read(&folder, "a.txt"), "agent\nme\n");
    }

    #[tokio::test]
    async fn undo_leaves_out_files_that_are_already_back() {
        let mut harness = Harness::new(scratch_dir()).await;
        let (started, mut agent, folder) = project_session(&mut harness).await;
        agent_turn(&mut harness, &started.id, &mut agent, |folder| {
            std::fs::write(folder.join("a.txt"), "agent\n").unwrap();
        })
        .await;
        std::fs::write(folder.join("a.txt"), "one\ntwo\n").unwrap();
        let session = harness.sessions.get(&started.id).await.unwrap();
        let preview = session.preview_undo(2).await.unwrap();
        assert_eq!(preview, UndoPreview::default());
    }

    #[tokio::test]
    async fn revert_restores_only_requested_files() {
        let mut harness = Harness::new(scratch_dir()).await;
        let repository = git::tests::repository().await;
        let projects = Arc::clone(&harness.sessions.shared.projects);
        let project = projects
            .add(&repository.display().to_string())
            .await
            .unwrap();
        let (started, _agent) = harness.start_worktree(&project.id, "Revert test").await;
        let session = harness.sessions.get(&started.id).await.unwrap();
        let folder = session.folder().await.unwrap();
        let original = std::fs::read_to_string(folder.join("a.txt")).unwrap();
        std::fs::write(folder.join("a.txt"), "dirty a\n").unwrap();
        std::fs::write(folder.join("b.txt"), "dirty b\n").unwrap();

        session.revert(&["a.txt".into()]).await.unwrap();
        assert_eq!(
            std::fs::read_to_string(folder.join("a.txt")).unwrap(),
            original
        );
        assert_eq!(
            std::fs::read_to_string(folder.join("b.txt")).unwrap(),
            "dirty b\n"
        );
    }

    #[tokio::test]
    async fn failed_send_during_open_question_does_not_mutate_choice_or_keep_uploads() {
        let mut harness = Harness::new(scratch_dir()).await;
        let uploads = Arc::clone(&harness.sessions.shared.uploads);
        let file = uploads
            .add(UploadsAddParams {
                name: "note.txt".into(),
                media_type: "text/plain".into(),
                data: String::new(),
            })
            .await
            .unwrap();
        let (started, agent) = harness.start("Start").await;
        agent.ask("Which one?").await;
        harness
            .until(&started.id, |session| {
                session.status == SessionStatus::Question
            })
            .await;

        let session = harness.sessions.get(&started.id).await.unwrap();
        let rejected = session
            .send(
                Draft {
                    text: "Should fail".into(),
                    attachments: vec![file.clone()],
                },
                "sonnet".into(),
                Some("high".into()),
                SendDelivery::Steer,
            )
            .await;
        assert!(rejected.is_err());
        let current = session.session().await;
        assert_eq!(current.choice.model, "opus");
        assert_eq!(current.choice.effort, None);
        assert!(
            harness
                .root
                .join("uploads")
                .join("pending")
                .join(&file.id)
                .exists()
        );
        assert!(!harness.root.join("uploads").join(&file.id).exists());
    }

    #[tokio::test]
    async fn invalid_undo_bails_before_stopping_the_agent_process() {
        let mut harness = Harness::new(scratch_dir()).await;
        let (started, mut agent) = harness.start("One").await;
        agent.finish().await;
        harness.until(&started.id, is_idle).await;

        let session = harness.sessions.get(&started.id).await.unwrap();
        assert!(session.undo(99, UndoScope::Everything).await.is_err());

        send(&session, "Two").await;
        assert_eq!(agent.message().await.1, "Two");
    }

    async fn add_upload(uploads: &Uploads, name: &str) -> mino_proto::Attachment {
        uploads
            .add(UploadsAddParams {
                name: name.into(),
                media_type: "text/plain".into(),
                data: String::new(),
            })
            .await
            .unwrap()
    }

    #[tokio::test]
    async fn queued_uploads_are_tracked_by_store_and_released_on_cancel_or_edit() {
        let mut harness = Harness::new(scratch_dir()).await;
        let uploads = Arc::clone(&harness.sessions.shared.uploads);
        let f_cancel = add_upload(&uploads, "cancel.txt").await;
        let f_edit_old = add_upload(&uploads, "edit_old.txt").await;
        let f_edit_new = add_upload(&uploads, "edit_new.txt").await;

        let (started, _agent) = harness.start("Turn 1").await;
        let session = harness.sessions.get(&started.id).await.unwrap();
        session
            .send(
                Draft {
                    text: "Queued 1".into(),
                    attachments: vec![f_cancel.clone()],
                },
                "opus".into(),
                None,
                SendDelivery::Queue,
            )
            .await
            .unwrap();
        session
            .send(
                Draft {
                    text: "Queued 2".into(),
                    attachments: vec![f_edit_old.clone()],
                },
                "opus".into(),
                None,
                SendDelivery::Queue,
            )
            .await
            .unwrap();

        let queued = session.session().await.queued;
        let store = Store::new(&harness.root.join("sessions"), &started.id);
        let listed = store.uploads().await.unwrap();
        assert!(listed.contains(&f_cancel.id));
        assert!(listed.contains(&f_edit_old.id));

        session.cancel_queued(&queued[0].id).await.unwrap();
        assert!(
            harness
                .root
                .join("uploads")
                .join("pending")
                .join(&f_cancel.id)
                .exists()
        );
        assert!(!harness.root.join("uploads").join(&f_cancel.id).exists());

        session
            .edit_queued(
                &queued[1].id,
                Draft {
                    text: "Queued 2 edited".into(),
                    attachments: vec![f_edit_new.clone()],
                },
            )
            .await
            .unwrap();
        assert!(
            harness
                .root
                .join("uploads")
                .join("pending")
                .join(&f_edit_old.id)
                .exists()
        );
        assert!(harness.root.join("uploads").join(&f_edit_new.id).exists());
    }

    #[tokio::test]
    async fn undo_releases_draft_attachments_and_removes_dropped_turn_attachments() {
        let mut harness = Harness::new(scratch_dir()).await;
        let uploads = Arc::clone(&harness.sessions.shared.uploads);
        let f_keep = add_upload(&uploads, "keep.txt").await;
        let f_undo_draft = add_upload(&uploads, "undo_draft.txt").await;
        let f_undo_drop = add_upload(&uploads, "undo_drop.txt").await;

        let (started, mut agent) = harness.start("Turn 1").await;
        let session = harness.sessions.get(&started.id).await.unwrap();
        agent.finish().await;
        harness.until(&started.id, is_idle).await;

        session
            .send(
                Draft {
                    text: "Turn 2".into(),
                    attachments: vec![f_keep.clone(), f_undo_draft.clone()],
                },
                "opus".into(),
                None,
                SendDelivery::Steer,
            )
            .await
            .unwrap();
        agent.message().await;
        agent.finish().await;
        harness.until(&started.id, is_idle).await;

        session
            .send(
                Draft {
                    text: "Turn 3".into(),
                    attachments: vec![f_undo_drop.clone()],
                },
                "opus".into(),
                None,
                SendDelivery::Steer,
            )
            .await
            .unwrap();
        agent.message().await;
        agent.finish().await;
        harness.until(&started.id, is_idle).await;

        let undone = session.undo(2, UndoScope::Messages).await.unwrap();
        assert_eq!(undone.text, "Turn 2");
        assert!(uploads.read(&f_undo_drop.id).await.is_err());
        assert!(
            harness
                .root
                .join("uploads")
                .join("pending")
                .join(&f_undo_draft.id)
                .exists()
        );
        assert!(
            harness
                .root
                .join("uploads")
                .join("pending")
                .join(&f_keep.id)
                .exists()
        );
    }

    #[tokio::test]
    async fn failed_queued_flush_restores_the_message_at_the_front() {
        let mut harness = Harness::new(scratch_dir()).await;
        let uploads = Arc::clone(&harness.sessions.shared.uploads);
        let file = uploads
            .add(UploadsAddParams {
                name: "gone.txt".into(),
                media_type: "text/plain".into(),
                data: String::new(),
            })
            .await
            .unwrap();
        let (started, agent) = harness.start("First").await;
        let session = harness.sessions.get(&started.id).await.unwrap();
        session
            .send(
                Draft {
                    text: "Queued".into(),
                    attachments: vec![file.clone()],
                },
                "opus".into(),
                None,
                SendDelivery::Queue,
            )
            .await
            .unwrap();
        uploads.remove(&file.id).await.unwrap();

        agent.finish().await;
        let restored = harness
            .until(&started.id, |session| {
                session.status == SessionStatus::Idle
                    && session
                        .queued
                        .first()
                        .is_some_and(|item| item.draft.text == "Queued")
            })
            .await;
        assert_eq!(restored.queued.len(), 1);
    }
}
