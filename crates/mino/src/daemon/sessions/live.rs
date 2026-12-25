use std::collections::{HashSet, VecDeque};
use std::path::{Path, PathBuf};
use std::pin::Pin;
use std::sync::Arc;
use std::time::Duration;

use anyhow::{Context, Result, bail};
use tokio::sync::{Mutex, broadcast, mpsc};
use tokio::task::JoinHandle;
use uuid::Uuid;

use mino_proto::{
    BackgroundTask, Draft, FileChange, FileDiff, History, Latest, Outcome, PullRequest,
    QueuedMessage, SendDelivery, Session, SessionStatus, SessionsSendParams, TranscriptEvent,
    UndoPreview, UndoScope,
};

use crate::daemon::agent::{
    self, AttachedFile, Input, Launch, Message, Output, Peek, RunningTask, ToolCall,
};
use crate::daemon::git::{self, Restore, Snapshots};
use crate::daemon::sessions::Shared;
use crate::daemon::sessions::conversation::{Conversation, Ended, Reading};
use crate::daemon::sessions::store::{Store, Summary};
use crate::daemon::sessions::subagents::Subagents;
use crate::daemon::unix_now_ms;

const EVENTS_CAPACITY: usize = 1024;
const REMEMBERED_KEYS: usize = 64;
const PEEK_TIMEOUT: Duration = Duration::from_secs(5);

#[derive(Debug)]
pub struct LiveSession {
    shared: Arc<Shared>,
    store: Store,
    state: Mutex<State>,
    events: broadcast::Sender<TranscriptEvent>,
    sent_keys: Mutex<VecDeque<String>>,
}

#[derive(Debug)]
struct State {
    summary: Summary,
    saved: Option<Summary>,
    conversation: Conversation,
    subagents: Subagents,
    process: Option<Process>,
    tasks: Vec<RunningTask>,
    is_deleted: bool,
}

impl State {
    async fn end_process(&mut self) {
        if let Some(process) = self.process.take() {
            process.close().await;
        }
        self.stop_background();
    }

    fn stop_background(&mut self) {
        self.tasks.clear();
        self.conversation.stop_background();
        self.subagents.stop_background();
    }

    fn background(&self) -> Vec<BackgroundTask> {
        self.tasks.iter().map(|task| self.placed(task)).collect()
    }

    fn referenced_uploads(&self) -> HashSet<String> {
        let mut ids = self.conversation.uploads();
        for item in &self.summary.session.queued {
            ids.extend(item.draft.attachments.iter().map(|file| file.id.clone()));
        }
        ids
    }

    fn placed(&self, task: &RunningTask) -> BackgroundTask {
        let item = task.item.as_deref();
        let entry = item.and_then(|item| self.conversation.entry_of(item));
        let inside = match entry {
            Some(_) => None,
            None => item.and_then(|item| self.subagents.place_of(item)),
        };
        let (subagent, inner_entry) = inside.unzip();
        BackgroundTask {
            id: task.id.clone(),
            title: task.title.clone(),
            started_at_ms: task.started_at_ms,
            entry: entry.or(inner_entry),
            subagent,
        }
    }
}

#[derive(Debug)]
struct Process {
    input: mpsc::UnboundedSender<Input>,
    task: JoinHandle<()>,
    receiver: JoinHandle<()>,
}

#[derive(Debug)]
struct UndoPlan {
    restores: Vec<Restore>,
    kept: Vec<String>,
}

impl Process {
    async fn close(self) {
        self.receiver.abort();
        drop(self.input);
        let _ = self.task.await;
    }
}

impl LiveSession {
    pub fn new(shared: Arc<Shared>, summary: Summary) -> Arc<Self> {
        Self::with(shared, summary, Conversation::default())
    }

    pub async fn load(shared: Arc<Shared>, summary: Summary) -> Result<Arc<Self>> {
        let store = Store::new(&shared.root, &summary.session.id);
        let conversation = Conversation::load(store.records().await?);
        let session = Self::with(shared, summary, conversation);
        let mut state = session.state.lock().await;
        state.stop_background();
        if state.conversation.status() == SessionStatus::Working {
            session.finish(&mut state, Outcome::Stopped).await;
        }
        session.publish(&mut state).await;
        drop(state);
        Ok(session)
    }

    fn with(shared: Arc<Shared>, summary: Summary, conversation: Conversation) -> Arc<Self> {
        Arc::new(Self {
            store: Store::new(&shared.root, &summary.session.id),
            shared,
            state: Mutex::new(State {
                summary,
                saved: None,
                conversation,
                subagents: Subagents::default(),
                process: None,
                tasks: Vec::new(),
                is_deleted: false,
            }),
            events: broadcast::Sender::new(EVENTS_CAPACITY),
            sent_keys: Mutex::default(),
        })
    }

    pub async fn subscribe(&self) -> (TranscriptEvent, broadcast::Receiver<TranscriptEvent>) {
        let state = self.state.lock().await;
        (state.conversation.snapshot(), self.events.subscribe())
    }

    pub async fn subscribe_subagent(
        &self,
        id: &str,
    ) -> Result<(TranscriptEvent, broadcast::Receiver<TranscriptEvent>)> {
        let mut state = self.state.lock().await;
        self.load_subagent(&mut state, id).await?;
        state.subagents.subscribe(id).context("unknown subagent")
    }

    pub async fn history(&self, before: u64) -> History {
        self.state.lock().await.conversation.history(before)
    }

    pub async fn folder(&self) -> Result<PathBuf> {
        let mut state = self.state.lock().await;
        self.restore_folder(&mut state).await?;
        Ok(state.summary.folder.clone())
    }

    pub async fn readable_folder(&self) -> Result<PathBuf> {
        self.readable(&self.state.lock().await.summary)
    }

    pub async fn session(&self) -> Session {
        self.state.lock().await.summary.session.clone()
    }

    pub async fn summary(&self) -> Summary {
        self.state.lock().await.summary.clone()
    }

    pub async fn send_once(self: &Arc<Self>, params: SessionsSendParams) -> Result<()> {
        let SessionsSendParams {
            key,
            draft,
            model,
            effort,
            delivery,
            ..
        } = params;
        let Some(key) = key else {
            return self.send(draft, model, effort, delivery).await;
        };
        let mut sent_keys = self.sent_keys.lock().await;
        if sent_keys.contains(&key) {
            return Ok(());
        }
        self.send(draft, model, effort, delivery).await?;
        if sent_keys.len() == REMEMBERED_KEYS {
            sent_keys.pop_front();
        }
        sent_keys.push_back(key);
        Ok(())
    }

    pub async fn send(
        self: &Arc<Self>,
        draft: Draft,
        model: String,
        effort: Option<String>,
        delivery: SendDelivery,
    ) -> Result<()> {
        let mut state = self.state.lock().await;
        if state.is_deleted {
            bail!("this session was deleted");
        }
        let status = state.conversation.status();
        if status == SessionStatus::Question {
            bail!("answer the question first");
        }
        self.restore_folder(&mut state).await?;
        let files = self.attach(&draft).await?;
        if delivery == SendDelivery::Queue && status == SessionStatus::Working {
            state.summary.session.queued.push(QueuedMessage {
                id: Uuid::new_v4().to_string(),
                model,
                effort,
                draft,
            });
            self.publish(&mut state).await;
            return Ok(());
        }
        let choice = &mut state.summary.session.choice;
        choice.model = model;
        choice.effort = effort;
        if status != SessionStatus::Working {
            self.begin_turn(&mut state).await;
        }
        let id = state.conversation.say(draft.clone());
        self.publish(&mut state).await;
        let message = message_of(&state, id, draft.text, files);
        self.deliver(&mut state, Input::Message(message)).await;
        self.publish(&mut state).await;
        Ok(())
    }

    pub async fn answer(self: &Arc<Self>, entry: u64, answers: Vec<String>) -> Result<()> {
        let mut state = self.state.lock().await;
        let answer = state
            .conversation
            .answer(entry, answers)
            .context("the question is no longer open")?;
        state.summary.session.is_unread = false;
        self.deliver(&mut state, Input::Answer(answer)).await;
        self.publish(&mut state).await;
        Ok(())
    }

    pub async fn stop(&self) -> Draft {
        let mut state = self.state.lock().await;
        let draft = state.conversation.withdraw_unread();
        if state.conversation.working_since_ms().is_some() {
            let is_told = state
                .process
                .as_ref()
                .is_some_and(|process| process.input.send(Input::Stop).is_ok());
            if !is_told {
                self.finish(&mut state, Outcome::Stopped).await;
            }
        }
        self.publish(&mut state).await;
        draft
    }

    pub async fn undo(&self, turn: u64, scope: UndoScope) -> Result<Draft> {
        let mut state = self.state.lock().await;
        if state.conversation.working_since_ms().is_some() {
            bail!("stop the agent first");
        }
        if !state.conversation.can_undo(turn) {
            bail!("there is nothing to undo");
        }
        state.end_process().await;
        if scope == UndoScope::Everything {
            self.restore_folder(&mut state).await?;
            let plan = self.plan_undo(&state, turn).await?;
            self.restore(&state.summary.folder, &plan.restores).await?;
        }
        let undone = state
            .conversation
            .undo(turn)
            .context("there is nothing to undo")?;
        state.summary.has_archive_suggestion = false;
        let agent = state.summary.session.choice.agent;
        let resume = state.summary.resume.take();
        state.summary.resume = resume.and_then(|resume| {
            agent::rewind(agent, resume.id, undone.last_kept, undone.first_removed)
        });
        let referenced = state.referenced_uploads();
        self.publish(&mut state).await;
        drop(state);
        for id in undone
            .images
            .iter()
            .chain(&undone.dropped_attachments)
            .filter(|id| !referenced.contains(id.as_str()))
        {
            let _ = self.shared.uploads.remove(id).await;
        }
        for file in undone
            .draft
            .attachments
            .iter()
            .filter(|file| !referenced.contains(&file.id))
        {
            let _ = self.shared.uploads.release(&file.id).await;
        }
        Ok(undone.draft)
    }

    pub async fn preview_undo(&self, turn: u64) -> Result<UndoPreview> {
        let mut state = self.state.lock().await;
        self.restore_folder(&mut state).await?;
        let plan = self.plan_undo(&state, turn).await?;
        let restored = plan.restores.into_iter().flat_map(|restore| restore.paths);
        Ok(UndoPreview {
            restored: restored.collect(),
            kept: plan.kept,
        })
    }

    pub async fn mark_read(&self) {
        let mut state = self.state.lock().await;
        state.summary.session.is_unread = false;
        self.publish(&mut state).await;
    }

    pub async fn mark_unread(&self) {
        let mut state = self.state.lock().await;
        state.summary.session.is_unread = true;
        self.publish(&mut state).await;
    }

    pub async fn archive(&self) {
        let mut state = self.state.lock().await;
        state.summary.session.is_archived = true;
        state.summary.session.is_pinned = false;
        self.publish(&mut state).await;
    }

    pub async fn unarchive(&self) -> Result<()> {
        let mut state = self.state.lock().await;
        self.restore_folder(&mut state).await?;
        state.summary.session.is_archived = false;
        self.publish(&mut state).await;
        Ok(())
    }

    pub async fn clear_folder(&self) -> Result<()> {
        let mut state = self.state.lock().await;
        let is_working = state.conversation.working_since_ms().is_some() || !state.tasks.is_empty();
        if is_working || state.is_deleted || !state.summary.is_clearable() {
            return Ok(());
        }
        state.end_process().await;
        state.summary.cleared = git::clear_worktree(&state.summary.folder).await?;
        self.publish(&mut state).await;
        Ok(())
    }

    pub async fn pin(&self) -> Result<()> {
        let mut state = self.state.lock().await;
        self.restore_folder(&mut state).await?;
        state.summary.session.is_pinned = true;
        state.summary.session.is_archived = false;
        self.publish(&mut state).await;
        Ok(())
    }

    pub async fn unpin(&self) {
        let mut state = self.state.lock().await;
        state.summary.session.is_pinned = false;
        self.publish(&mut state).await;
    }

    pub async fn set_pull_request(&self, pull_request: PullRequest) {
        let mut state = self.state.lock().await;
        state.summary.session.pull_request = Some(pull_request);
        self.publish(&mut state).await;
    }

    pub async fn cancel_queued(&self, queued_id: &str) -> Result<()> {
        let mut state = self.state.lock().await;
        let position = state
            .summary
            .session
            .queued
            .iter()
            .position(|item| item.id == queued_id)
            .context("queued message not found")?;
        let removed = state.summary.session.queued.remove(position);
        let referenced = state.referenced_uploads();
        let released: Vec<String> = removed
            .draft
            .attachments
            .into_iter()
            .map(|file| file.id)
            .filter(|id| !referenced.contains(id))
            .collect();
        self.publish(&mut state).await;
        drop(state);
        for id in &released {
            let _ = self.shared.uploads.release(id).await;
        }
        Ok(())
    }

    pub async fn edit_queued(&self, queued_id: &str, draft: Draft) -> Result<()> {
        let mut state = self.state.lock().await;
        let position = state
            .summary
            .session
            .queued
            .iter()
            .position(|item| item.id == queued_id)
            .context("queued message not found")?;
        self.attach(&draft).await?;
        let previous = std::mem::replace(&mut state.summary.session.queued[position].draft, draft);
        let referenced = state.referenced_uploads();
        let released: Vec<String> = previous
            .attachments
            .into_iter()
            .map(|file| file.id)
            .filter(|id| !referenced.contains(id))
            .collect();
        self.publish(&mut state).await;
        drop(state);
        for id in &released {
            let _ = self.shared.uploads.release(id).await;
        }
        Ok(())
    }

    async fn restore_queued(&self, queued: QueuedMessage) {
        let mut state = self.state.lock().await;
        if state.is_deleted {
            return;
        }
        state.summary.session.queued.insert(0, queued);
        self.publish(&mut state).await;
    }

    pub async fn revert(&self, paths: &[String]) -> Result<()> {
        let folder = self.folder().await?;
        let store = self.store.objects();
        let snapshots = Snapshots {
            folder: &folder,
            store: &store,
        };
        snapshots.revert(paths).await?;
        self.shared.projects.refresh().await;
        Ok(())
    }

    pub async fn rename(&self, title: String) {
        let mut state = self.state.lock().await;
        state.summary.session.title = title;
        state.summary.is_renamed = true;
        self.publish(&mut state).await;
    }

    pub async fn stop_task(&self, task: &str) -> Result<()> {
        let state = self.state.lock().await;
        if !state.tasks.iter().any(|known| known.id == task) {
            return Ok(());
        }
        let task = task.to_owned();
        state
            .process
            .as_ref()
            .and_then(|process| process.input.send(Input::StopTask { task }).ok())
            .context("the agent is not running")
    }

    pub async fn step(&self, subagent: Option<&str>, entry: u64) -> Result<String> {
        if let Some(output) = self.peek(subagent, entry).await {
            return Ok(output);
        }
        let mut state = self.state.lock().await;
        let detail = match subagent {
            Some(id) => {
                self.load_subagent(&mut state, id).await?;
                state.subagents.detail(id, entry)
            }
            None => state.conversation.detail(entry),
        };
        Ok(detail.context("unknown step")?.to_owned())
    }

    pub async fn changes(&self, turn: u64) -> Result<Vec<FileDiff>> {
        let state = self.state.lock().await;
        let (before, after) = state
            .conversation
            .trees(turn)
            .context("this turn has no changed files")?;
        let folder = self.readable(&state.summary)?;
        let store = self.store.objects();
        let snapshots = Snapshots {
            folder: &folder,
            store: &store,
        };
        snapshots.diffs(before, after).await
    }

    pub async fn uncommitted(&self) -> Result<Vec<FileDiff>> {
        let summary = self.summary().await;
        if summary.cleared.is_some() {
            return Ok(Vec::new());
        }
        let store = self.store.objects();
        let snapshots = Snapshots {
            folder: &summary.folder,
            store: &store,
        };
        snapshots.uncommitted().await
    }

    async fn peek(&self, subagent: Option<&str>, entry: u64) -> Option<String> {
        let (reply, mut replies) = mpsc::channel(1);
        {
            let state = self.state.lock().await;
            let task = state
                .background()
                .into_iter()
                .find(|task| task.entry == Some(entry) && task.subagent.as_deref() == subagent)?;
            let peek = Input::Peek(Peek {
                task: task.id,
                reply,
            });
            state.process.as_ref()?.input.send(peek).ok()?;
        }
        tokio::time::timeout(PEEK_TIMEOUT, replies.recv())
            .await
            .ok()?
    }

    pub async fn close(&self) {
        let mut state = self.state.lock().await;
        state.end_process().await;
        self.publish(&mut state).await;
    }

    pub async fn delete(&self) {
        let mut state = self.state.lock().await;
        state.is_deleted = true;
        state.conversation = Conversation::default();
        state.subagents = Subagents::default();
        if let Some(process) = state.process.take() {
            process.close().await;
        }
    }

    fn readable(&self, summary: &Summary) -> Result<PathBuf> {
        match (&summary.cleared, &summary.session.project) {
            (Some(_), Some(project)) => self.shared.projects.folder(project),
            _ => Ok(summary.folder.clone()),
        }
    }

    async fn restore_folder(&self, state: &mut State) -> Result<()> {
        let Some(head) = &state.summary.cleared else {
            return Ok(());
        };
        let repository = self.readable(&state.summary)?;
        git::restore_worktree(&repository, &state.summary.folder, head)
            .await
            .context("failed to bring the worktree back")?;
        state.summary.cleared = None;
        self.publish(state).await;
        Ok(())
    }

    async fn attach(&self, draft: &Draft) -> Result<Vec<AttachedFile>> {
        let mut files = Vec::new();
        for attachment in &draft.attachments {
            files.push(self.shared.uploads.attach(attachment).await?);
        }
        Ok(files)
    }

    async fn deliver(self: &Arc<Self>, state: &mut State, input: Input) {
        state.summary.has_archive_suggestion = false;
        let is_sent = state
            .process
            .as_ref()
            .is_some_and(|process| process.input.send(input.clone()).is_ok());
        if is_sent {
            return;
        }
        if let Err(err) = self.launch(state, input).await {
            let message = format!("{err:#}");
            self.finish(state, Outcome::Failed { message }).await;
        }
    }

    async fn launch(self: &Arc<Self>, state: &mut State, input: Input) -> Result<()> {
        state.end_process().await;
        let launch = Launch {
            choice: state.summary.session.choice.clone(),
            folder: state.summary.folder.clone(),
            resume: state.summary.resume.clone(),
        };
        let inputs = self.with_unread(state, input).await?;
        let process = self.shared.agents.launch(launch).await?;
        for input in inputs {
            process
                .input
                .send(input)
                .context("the agent closed right away")?;
        }
        state.process = Some(Process {
            input: process.input,
            task: process.task,
            receiver: tokio::spawn(receive(Arc::clone(self), process.output)),
        });
        Ok(())
    }

    async fn with_unread(&self, state: &State, input: Input) -> Result<Vec<Input>> {
        let unread = state.conversation.unread();
        let is_unread = |message: &Message| unread.iter().any(|(id, _)| *id == message.id);
        let mut inputs = match input {
            Input::Message(message) if is_unread(&message) => Vec::new(),
            input => vec![input],
        };
        for (id, draft) in unread {
            let files = self.attach(&draft).await?;
            inputs.push(Input::Message(message_of(state, id, draft.text, files)));
        }
        Ok(inputs)
    }

    async fn receive(&self, output: Output) -> Option<QueuedMessage> {
        let mut state = self.state.lock().await;
        let is_working = state.conversation.working_since_ms().is_some();
        if output.is_last() {
            state.process = None;
            state.stop_background();
        }
        let mut next_queued = None;
        match output {
            Output::Started { id } => {
                state.summary.resume = Some(agent::Resume { id, rewind: None });
            }
            Output::Titled { title } => {
                if !state.summary.is_renamed {
                    state.summary.session.title = title;
                }
            }
            Output::Background { tasks } => state.tasks = tasks,
            Output::Delayed { delay } => state.summary.session.delay = delay,
            Output::Used { context } => state.summary.session.context = Some(context),
            Output::Limited { limits } => {
                let agent = state.summary.session.choice.agent;
                self.shared.limited(agent, limits);
            }
            Output::Woke { by } => {
                if !is_working {
                    let now = unix_now_ms();
                    let before = self.snapshot(&state.summary).await;
                    state.conversation.wake(now, before, by);
                    state.summary.has_archive_suggestion = false;
                    state.summary.session.updated_at_ms = now;
                }
            }
            Output::Called { id, call } => {
                if !is_working {
                    self.begin_turn(&mut state).await;
                }
                let result = self.perform(&mut state, call).await;
                let result = result.map_err(|err| format!("{err:#}"));
                if let Some(process) = &state.process {
                    let _ = process.input.send(Input::Return { id, result });
                }
            }
            Output::Finished { outcome } if is_working => {
                let can_flush = outcome == Outcome::Done;
                self.finish(&mut state, outcome).await;
                if can_flush && !state.is_deleted && !state.summary.session.queued.is_empty() {
                    next_queued = Some(state.summary.session.queued.remove(0));
                }
            }
            Output::Exited { error } if is_working => {
                let message = exit_message(error);
                self.finish(&mut state, Outcome::Failed { message }).await;
            }
            Output::Finished { .. } | Output::Exited { .. } | Output::Read { .. }
                if !is_working => {}
            output if !is_working && !output.opens_turn() => state.conversation.settle(output),
            output => {
                if !is_working {
                    self.begin_turn(&mut state).await;
                }
                if matches!(output, Output::Asked { .. }) {
                    state.summary.session.is_unread = true;
                    state.summary.session.updated_at_ms = unix_now_ms();
                }
                if let Output::Delegated { delegation, .. } = &output {
                    self.recall_subagent(&mut state, &delegation.subagent).await;
                }
                let State {
                    conversation,
                    subagents,
                    ..
                } = &mut *state;
                subagents.receive(conversation, output, unix_now_ms());
            }
        }
        self.publish(&mut state).await;
        next_queued
    }

    async fn perform(&self, state: &mut State, call: ToolCall) -> Result<String> {
        match call {
            ToolCall::ShowImages { images } => {
                let uploads = &self.shared.uploads;
                let shown = uploads.show(&state.summary.folder, images).await?;
                state.conversation.show(shown);
                Ok("Shown above your reply.".to_owned())
            }
            ToolCall::SuggestArchive {} => {
                state.summary.has_archive_suggestion = true;
                Ok("Suggested. Now write your final reply.".to_owned())
            }
        }
    }

    async fn recall_subagent(&self, state: &mut State, id: &str) {
        let Err(err) = self.load_subagent(state, id).await else {
            return;
        };
        let session = &state.summary.session.id;
        self.shared
            .log
            .line(format_args!("session {session}: {err:#}"));
    }

    async fn load_subagent(&self, state: &mut State, id: &str) -> Result<()> {
        if state.subagents.has(id) {
            return Ok(());
        }
        let records = self.store.subagent_records(id).await?;
        if !records.is_empty() {
            state.subagents.restore(id, records, unix_now_ms());
        }
        Ok(())
    }

    async fn begin_turn(&self, state: &mut State) {
        let now = unix_now_ms();
        let before = self.snapshot(&state.summary).await;
        let unread = if state.process.is_some() {
            Reading::Done
        } else {
            Reading::Waiting
        };
        state.conversation.begin_turn(now, before, unread);
        state.summary.has_archive_suggestion = false;
        state.summary.session.updated_at_ms = now;
    }

    async fn finish(&self, state: &mut State, outcome: Outcome) {
        state.summary.session.is_unread = outcome != Outcome::Stopped;
        state.summary.has_archive_suggestion &= outcome == Outcome::Done;
        state.summary.session.delay = None;
        let after = self.snapshot(&state.summary).await;
        let changes = self.changes_since(state, after.as_deref()).await;
        let now = unix_now_ms();
        state.subagents.finish_all(now);
        state.conversation.finish(Ended {
            at_ms: now,
            outcome,
            after,
            changes,
        });
        state.summary.session.updated_at_ms = now;
        if state.process.is_some() && state.conversation.has_unread() {
            self.begin_turn(state).await;
        }
        if state.summary.session.project.is_some() {
            state.summary.last_branch = git::branch(&state.summary.folder).await;
        }
        self.shared.pull_request_check.notify_one();
        self.shared.projects.refresh().await;
    }

    async fn plan_undo(&self, state: &State, turn: u64) -> Result<UndoPlan> {
        let mut plan = UndoPlan {
            restores: state.conversation.restores(turn),
            kept: Vec::new(),
        };
        if plan.restores.is_empty() {
            return Ok(plan);
        }
        let store = self.store.objects();
        let snapshots = Snapshots {
            folder: &state.summary.folder,
            store: &store,
        };
        let now = snapshots.take().await?;
        let mut edited = HashSet::new();
        for gap in state.conversation.gaps(turn) {
            let changes = snapshots.changes(&gap.from, gap.to.as_ref().unwrap_or(&now));
            let paths = changes.await?.into_iter().map(|change| change.path);
            edited.extend(paths.filter(|path| gap.touched.contains(path)));
        }
        for restore in &mut plan.restores {
            let changes = snapshots.changes(&restore.tree, &now).await?;
            let differing: HashSet<String> =
                changes.into_iter().map(|change| change.path).collect();
            restore.paths.retain(|path| differing.contains(path));
            let kept = restore.paths.extract_if(.., |path| edited.contains(path));
            plan.kept.extend(kept);
        }
        plan.restores.retain(|restore| !restore.paths.is_empty());
        Ok(plan)
    }

    async fn restore(&self, folder: &Path, restores: &[Restore]) -> Result<()> {
        let store = self.store.objects();
        let snapshots = Snapshots {
            folder,
            store: &store,
        };
        for restore in restores {
            snapshots.restore(restore).await?;
        }
        Ok(())
    }

    async fn snapshot(&self, summary: &Summary) -> Option<String> {
        summary.session.project.as_ref()?;
        let store = self.store.objects();
        let snapshots = Snapshots {
            folder: &summary.folder,
            store: &store,
        };
        snapshots.take().await.ok()
    }

    async fn changes_since(&self, state: &State, after: Option<&str>) -> Vec<FileChange> {
        let Some((before, after)) = state.conversation.tree_before_turn().zip(after) else {
            return Vec::new();
        };
        let store = self.store.objects();
        let snapshots = Snapshots {
            folder: &state.summary.folder,
            store: &store,
        };
        snapshots.changes(before, after).await.unwrap_or_default()
    }

    async fn publish(&self, state: &mut State) {
        if state.is_deleted {
            return;
        }
        let saved = self.save(state).await;
        let session = &state.summary.session;
        self.shared.publish(session);
        if let Err(err) = saved {
            let id = &session.id;
            self.shared.log.line(format_args!("session {id}: {err:#}"));
        }
    }

    async fn save(&self, state: &mut State) -> Result<()> {
        let events = state.conversation.take_events();
        let is_rewritten = events
            .iter()
            .any(|event| matches!(event, TranscriptEvent::Snapshot { .. }));
        let records: Vec<_> = events
            .iter()
            .filter_map(|event| state.conversation.record_of(event))
            .collect();
        for event in events {
            let _ = self.events.send(event);
        }
        let background = state.background();
        let session = &mut state.summary.session;
        session.status = state.conversation.status();
        session.working_since_ms = state.conversation.working_since_ms();
        session.background = background;
        session.latest = state
            .conversation
            .latest()
            .filter(|latest| session.is_unread || !matches!(latest, Latest::Reply { .. }));
        state.summary.settle_archive_suggestion();
        if is_rewritten {
            self.store.rewrite(&state.conversation.records()).await?;
        } else {
            self.store.append(&records).await?;
        }
        for unsaved in state.subagents.take_unsaved() {
            self.store
                .append_subagent(&unsaved.subagent, &unsaved.records)
                .await?;
        }
        if state.saved.as_ref() != Some(&state.summary) {
            self.store.save(&state.summary).await?;
            state.saved = Some(state.summary.clone());
        }
        Ok(())
    }
}

fn receive(
    session: Arc<LiveSession>,
    mut outputs: mpsc::Receiver<Output>,
) -> Pin<Box<dyn Future<Output = ()> + Send>> {
    Box::pin(async move {
        while let Some(output) = outputs.recv().await {
            let is_last = output.is_last();
            if let Some(queued) = session.receive(output).await {
                let next = Arc::clone(&session);
                tokio::spawn(async move {
                    if let Err(err) = next
                        .send(
                            queued.draft.clone(),
                            queued.model.clone(),
                            queued.effort.clone(),
                            SendDelivery::Steer,
                        )
                        .await
                    {
                        eprintln!("failed to send queued message {}: {err:#}", queued.id);
                        next.restore_queued(queued).await;
                    }
                });
            }
            if is_last {
                break;
            }
        }
    })
}

fn message_of(state: &State, id: u64, text: String, files: Vec<AttachedFile>) -> Message {
    let choice = &state.summary.session.choice;
    Message {
        id,
        text,
        files,
        model: choice.model.clone(),
        effort: choice.effort.clone(),
    }
}

fn exit_message(error: String) -> String {
    if error.is_empty() {
        "the agent closed unexpectedly".to_owned()
    } else {
        error
    }
}
