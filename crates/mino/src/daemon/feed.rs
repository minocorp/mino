use std::sync::Arc;

use anyhow::Result;
use serde::Serialize;
use serde_json::Value;
use tokio::sync::{broadcast, watch};

use mino_proto::{
    MachineSettings, Project, Session, Status, TerminalEvent, Topic, TranscriptEvent,
};

use crate::daemon::Daemon;
use crate::daemon::sessions::LiveSession;
use crate::daemon::terminals::LiveTerminal;

#[derive(Debug)]
pub enum Feed {
    Daemon(watch::Receiver<Status>),
    Projects(watch::Receiver<Vec<Project>>),
    Sessions(watch::Receiver<Vec<Session>>),
    Settings(watch::Receiver<MachineSettings>),
    Transcript(Transcript),
    Terminal(TerminalOutput),
}

#[derive(Debug)]
pub struct Transcript {
    session: Arc<LiveSession>,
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
            Topic::Sessions => Ok(Self::Sessions(from_now(daemon.sessions.subscribe()))),
            Topic::Settings => Ok(Self::Settings(from_now(daemon.machine.subscribe()))),
            Topic::Session(id) => {
                let session = daemon.sessions.get(&id).await?;
                let (snapshot, events) = session.subscribe().await;
                Ok(Self::Transcript(Transcript {
                    session,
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
            Self::Sessions(receiver) => next_of(receiver).await,
            Self::Settings(receiver) => next_of(receiver).await,
            Self::Transcript(transcript) => Some(to_value(&transcript.next().await?)),
            Self::Terminal(output) => Some(to_value(&output.next().await?)),
        }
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
                let (snapshot, events) = self.session.subscribe().await;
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
