use std::sync::Arc;
use std::time::Duration;

use anyhow::Result;
use serde::Serialize;
use serde_json::Value;
use tokio::sync::{broadcast, watch};
use tokio::time::Instant;

use mino_proto::{
    Latest, MachineSettings, Project, Session, Status, TerminalEvent, Topic, TranscriptEvent,
};

use crate::daemon::Daemon;
use crate::daemon::sessions::LiveSession;
use crate::daemon::terminals::LiveTerminal;

const STEP_PAUSE: Duration = Duration::from_secs(2);

#[derive(Debug)]
pub enum Feed {
    Daemon(watch::Receiver<Status>),
    Projects(watch::Receiver<Vec<Project>>),
    Sessions(SessionList),
    Settings(watch::Receiver<MachineSettings>),
    Transcript(Transcript),
    Terminal(TerminalOutput),
}

#[derive(Debug)]
pub struct SessionList {
    receiver: watch::Receiver<Vec<Session>>,
    sent: Option<Vec<Session>>,
    sent_at: Instant,
}

#[derive(Debug)]
pub struct Transcript {
    session: Arc<LiveSession>,
    subagent: Option<String>,
    snapshot: Option<TranscriptEvent>,
    events: broadcast::Receiver<TranscriptEvent>,
}

#[derive(Debug)]
pub struct TerminalOutput {
    terminal: Arc<LiveTerminal>,
    snapshot: Option<TerminalEvent>,
    events: broadcast::Receiver<TerminalEvent>,
    has_exited: bool,
}

impl Feed {
    pub async fn open(daemon: &Arc<Daemon>, topic: Topic) -> Result<Self> {
        match topic {
            Topic::Daemon => Ok(Self::Daemon(from_now(daemon.status.subscribe()))),
            Topic::Projects => {
                daemon.projects.refresh().await;
                Ok(Self::Projects(from_now(daemon.projects.subscribe())))
            }
            Topic::Sessions => Ok(Self::Sessions(SessionList::new(
                daemon.sessions.subscribe(),
            ))),
            Topic::Settings => Ok(Self::Settings(from_now(daemon.machine.subscribe()))),
            Topic::Session(id) => {
                let session = daemon.sessions.get(&id).await?;
                let (snapshot, events) = session.subscribe().await;
                Ok(Self::Transcript(Transcript {
                    session,
                    subagent: None,
                    snapshot: Some(snapshot),
                    events,
                }))
            }
            Topic::Subagent { session, id } => {
                let session = daemon.sessions.get(&session).await?;
                let (snapshot, events) = session.subscribe_subagent(&id).await?;
                Ok(Self::Transcript(Transcript {
                    session,
                    subagent: Some(id),
                    snapshot: Some(snapshot),
                    events,
                }))
            }
            Topic::Terminal(id) => {
                let terminal = daemon.terminals.get(&id)?;
                let (snapshot, events) = terminal.subscribe();
                Ok(Self::Terminal(TerminalOutput {
                    terminal,
                    snapshot: Some(snapshot),
                    events,
                    has_exited: false,
                }))
            }
        }
    }

    pub async fn next(&mut self) -> Option<Value> {
        match self {
            Self::Daemon(receiver) => next_of(receiver).await,
            Self::Projects(receiver) => next_of(receiver).await,
            Self::Sessions(list) => Some(to_value(&list.next().await?)),
            Self::Settings(receiver) => next_of(receiver).await,
            Self::Transcript(transcript) => Some(to_value(&transcript.next().await?)),
            Self::Terminal(output) => Some(to_value(&output.next().await?)),
        }
    }
}

impl SessionList {
    fn new(receiver: watch::Receiver<Vec<Session>>) -> Self {
        Self {
            receiver: from_now(receiver),
            sent: None,
            sent_at: Instant::now(),
        }
    }

    async fn next(&mut self) -> Option<&[Session]> {
        self.receiver.changed().await.ok()?;
        let list = loop {
            let list = self.receiver.borrow_and_update().clone();
            let is_urgent = self
                .sent
                .as_ref()
                .is_none_or(|sent| !only_steps_differ(sent, &list));
            if is_urgent {
                break list;
            }
            let pause = self.sent_at + STEP_PAUSE;
            let Ok(changed) = tokio::time::timeout_at(pause, self.receiver.changed()).await else {
                break list;
            };
            changed.ok()?;
        };
        self.sent_at = Instant::now();
        Some(self.sent.insert(list))
    }
}

impl Transcript {
    async fn next(&mut self) -> Option<TranscriptEvent> {
        if let Some(snapshot) = self.snapshot.take() {
            return Some(snapshot);
        }
        match self.events.recv().await {
            Ok(event) => Some(event),
            Err(broadcast::error::RecvError::Closed) => None,
            Err(broadcast::error::RecvError::Lagged(_)) => {
                let (snapshot, events) = match &self.subagent {
                    Some(id) => self.session.subscribe_subagent(id).await.ok()?,
                    None => self.session.subscribe().await,
                };
                self.events = events;
                Some(snapshot)
            }
        }
    }
}

impl TerminalOutput {
    async fn next(&mut self) -> Option<TerminalEvent> {
        if let Some(snapshot) = self.snapshot.take() {
            return Some(snapshot);
        }
        if self.has_exited {
            return None;
        }
        match self.events.recv().await {
            Ok(event) => {
                self.has_exited = event == TerminalEvent::Exited;
                Some(event)
            }
            Err(broadcast::error::RecvError::Closed) => None,
            Err(broadcast::error::RecvError::Lagged(_)) => {
                let (snapshot, events) = self.terminal.subscribe();
                self.events = events;
                Some(snapshot)
            }
        }
    }
}

fn only_steps_differ(known: &[Session], list: &[Session]) -> bool {
    known.len() == list.len()
        && known.iter().zip(list).all(|(known, session)| {
            known == session
                || (is_at_a_step(known) || is_at_a_step(session))
                    && without_latest(known) == without_latest(session)
        })
}

fn is_at_a_step(session: &Session) -> bool {
    matches!(session.latest, Some(Latest::Step { .. }))
}

fn without_latest(session: &Session) -> Session {
    Session {
        latest: None,
        ..session.clone()
    }
}

fn from_now<T>(mut receiver: watch::Receiver<T>) -> watch::Receiver<T> {
    receiver.mark_changed();
    receiver
}

async fn next_of<T: Serialize>(receiver: &mut watch::Receiver<T>) -> Option<Value> {
    receiver.changed().await.ok()?;
    Some(to_value(&*receiver.borrow_and_update()))
}

fn to_value(value: &impl Serialize) -> Value {
    serde_json::to_value(value).expect("topic values always serialize")
}

#[cfg(test)]
mod tests {
    use mino_proto::{Action, Agent, ModelChoice, SessionStatus, Step, StepStatus};

    use super::*;

    fn at_step(target: &str) -> Session {
        Session {
            id: "s1".into(),
            title: "Fix it".into(),
            choice: ModelChoice {
                agent: Agent::Claude,
                model: "opus".into(),
                effort: None,
            },
            project: None,
            worktree_branch: None,
            pull_request: None,
            status: SessionStatus::Working,
            is_unread: false,
            is_archived: false,
            is_archive_suggested: false,
            is_pinned: false,
            queued: Vec::new(),
            updated_at_ms: 0,
            working_since_ms: None,
            latest: Some(Latest::Step {
                step: Step {
                    action: Action::Run,
                    target: target.into(),
                    status: StepStatus::Running,
                    added: 0,
                    removed: 0,
                    subagent: None,
                    is_background: false,
                },
            }),
            background: Vec::new(),
            delay: None,
            context: None,
        }
    }

    #[tokio::test(start_paused = true)]
    async fn an_empty_first_list_goes_at_once() {
        let sender = watch::Sender::new(Vec::new());
        let started = Instant::now();
        let mut list = SessionList::new(sender.subscribe());
        assert_eq!(list.next().await.unwrap(), []);
        assert_eq!(started.elapsed(), Duration::ZERO);
    }

    #[tokio::test(start_paused = true)]
    async fn steps_wait_their_turn_and_everything_else_goes_at_once() {
        let sender = watch::Sender::new(vec![at_step("one")]);
        let mut list = SessionList::new(sender.subscribe());
        assert_eq!(list.next().await.unwrap(), [at_step("one")]);

        let started = Instant::now();
        sender.send_replace(vec![at_step("two")]);
        assert_eq!(list.next().await.unwrap(), [at_step("two")]);
        assert_eq!(started.elapsed(), STEP_PAUSE);

        let asked = Session {
            status: SessionStatus::Question,
            ..at_step("two")
        };
        sender.send_replace(vec![asked.clone()]);
        assert_eq!(list.next().await.unwrap(), [asked]);
        assert_eq!(started.elapsed(), STEP_PAUSE);
    }
}
