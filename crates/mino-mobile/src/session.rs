use std::sync::{Arc, Mutex, MutexGuard, PoisonError};
use std::time::Duration;

use base64::Engine;
use base64::engine::general_purpose::STANDARD;
use tokio::runtime::Handle;
use tokio::sync::Notify;
use tokio::task::JoinHandle;
use tokio::time::{Instant, sleep_until};

use mino_client::{Changed, Link, Outline, Subscription, Transcript};
use mino_proto::{
    Draft, Method, ModelChoice, SendDelivery, SessionParams, SessionsAnswer, SessionsAnswerParams,
    SessionsBackgroundStop, SessionsBackgroundStopParams, SessionsChanges, SessionsChangesParams,
    SessionsHistory, SessionsHistoryParams, SessionsQueueCancel, SessionsQueueCancelParams,
    SessionsRead, SessionsRevert, SessionsRevertParams, SessionsSend, SessionsSendParams,
    SessionsStep, SessionsStepParams, SessionsStop, SessionsUncommitted, SessionsUndo,
    SessionsUndoParams, SessionsUndoPreview, SessionsUndoPreviewParams, Topic, TranscriptEvent,
    UndoPreview, UndoScope, UploadsRead, UploadsReadParams,
};

use crate::diff::{self, DiffFile};
use crate::engine::run;
use crate::error::CoreError;
use crate::records::TranscriptUpdate;

const FRAME: Duration = Duration::from_millis(16);

#[uniffi::export(with_foreign)]
pub trait SessionListener: Send + Sync {
    fn on_transcript(&self, update: TranscriptUpdate);
    fn on_failure(&self, failure: CoreError);
}

#[derive(Debug, uniffi::Object)]
pub struct SessionLink {
    id: String,
    subagent: Option<String>,
    link: Arc<Link>,
    runtime: Handle,
    transcript: Arc<Mutex<Transcript>>,
    refresh: Arc<Notify>,
    task: JoinHandle<()>,
}

impl SessionLink {
    pub(crate) fn open(
        link: Arc<Link>,
        runtime: Handle,
        id: String,
        subagent: Option<String>,
        listener: Arc<dyn SessionListener>,
    ) -> Self {
        let transcript = Arc::new(Mutex::new(Transcript::default()));
        let refresh = Arc::new(Notify::new());
        let feed = link.subscribe(match &subagent {
            Some(subagent) => Topic::Subagent {
                session: id.clone(),
                id: subagent.clone(),
            },
            None => Topic::Session(id.clone()),
        });
        let task = runtime.spawn(follow(
            feed,
            Arc::clone(&transcript),
            Arc::clone(&refresh),
            listener,
        ));
        Self {
            id,
            subagent,
            link,
            runtime,
            transcript,
            refresh,
            task,
        }
    }

    async fn call<M>(&self, params: M::Params) -> Result<M::Output, CoreError>
    where
        M: Method + 'static,
        M::Params: Send + Sync + 'static,
        M::Output: Send + 'static,
    {
        let link = Arc::clone(&self.link);
        run(&self.runtime, async move {
            Ok(link.request::<M>(&params).await?)
        })
        .await
    }
}

#[uniffi::export]
impl SessionLink {
    pub async fn send(
        &self,
        key: String,
        draft: Draft,
        choice: ModelChoice,
        delivery: SendDelivery,
    ) -> Result<(), CoreError> {
        let params = SessionsSendParams {
            id: self.id.clone(),
            key: Some(key),
            model: choice.model,
            effort: choice.effort,
            delivery,
            draft,
        };
        self.call::<SessionsSend>(params).await
    }

    pub async fn answer(&self, entry: u64, answers: Vec<String>) -> Result<(), CoreError> {
        let params = SessionsAnswerParams {
            id: self.id.clone(),
            entry,
            answers,
        };
        self.call::<SessionsAnswer>(params).await
    }

    pub async fn stop(&self) -> Result<Draft, CoreError> {
        let params = SessionParams {
            id: self.id.clone(),
        };
        self.call::<SessionsStop>(params).await
    }

    pub async fn stop_background(&self, task: String) -> Result<(), CoreError> {
        let params = SessionsBackgroundStopParams {
            id: self.id.clone(),
            task,
        };
        self.call::<SessionsBackgroundStop>(params).await
    }

    pub async fn undo(&self, turn: u64, scope: UndoScope) -> Result<Draft, CoreError> {
        let params = SessionsUndoParams {
            id: self.id.clone(),
            turn,
            scope,
        };
        self.call::<SessionsUndo>(params).await
    }

    pub async fn preview_undo(&self, turn: u64) -> Result<UndoPreview, CoreError> {
        let params = SessionsUndoPreviewParams {
            id: self.id.clone(),
            turn,
        };
        self.call::<SessionsUndoPreview>(params).await
    }

    pub async fn cancel_queued(&self, queued: String) -> Result<(), CoreError> {
        let params = SessionsQueueCancelParams {
            id: self.id.clone(),
            queued_id: queued,
        };
        self.call::<SessionsQueueCancel>(params).await
    }

    pub async fn revert(&self, paths: Vec<String>) -> Result<(), CoreError> {
        let params = SessionsRevertParams {
            id: self.id.clone(),
            paths,
        };
        self.call::<SessionsRevert>(params).await
    }

    pub async fn mark_read(&self) -> Result<(), CoreError> {
        let params = SessionParams {
            id: self.id.clone(),
        };
        self.call::<SessionsRead>(params).await
    }

    pub async fn step_output(
        &self,
        subagent: Option<String>,
        entry: u64,
    ) -> Result<String, CoreError> {
        let params = SessionsStepParams {
            id: self.id.clone(),
            subagent: subagent.or_else(|| self.subagent.clone()),
            entry,
        };
        self.call::<SessionsStep>(params).await
    }

    pub async fn image(&self, id: String) -> Result<Vec<u8>, CoreError> {
        let encoded = self.call::<UploadsRead>(UploadsReadParams { id }).await?;
        STANDARD.decode(encoded).map_err(|err| CoreError::Rejected {
            message: err.to_string(),
        })
    }

    pub async fn changes(&self, turn: u64) -> Result<Vec<DiffFile>, CoreError> {
        let link = Arc::clone(&self.link);
        let params = SessionsChangesParams {
            id: self.id.clone(),
            turn,
        };
        run(&self.runtime, async move {
            let diffs = link.request::<SessionsChanges>(&params).await?;
            Ok(diffs.into_iter().map(diff::file_of).collect())
        })
        .await
    }

    pub async fn uncommitted(&self) -> Result<Vec<DiffFile>, CoreError> {
        let link = Arc::clone(&self.link);
        let params = SessionParams {
            id: self.id.clone(),
        };
        run(&self.runtime, async move {
            let diffs = link.request::<SessionsUncommitted>(&params).await?;
            Ok(diffs.into_iter().map(diff::file_of).collect())
        })
        .await
    }

    pub async fn load_earlier(&self) -> Result<(), CoreError> {
        let before = {
            let transcript = lock(&self.transcript);
            transcript.first_turn().filter(|_| transcript.has_earlier)
        };
        let Some(before) = before else {
            return Ok(());
        };
        let params = SessionsHistoryParams {
            id: self.id.clone(),
            before,
        };
        let history = self.call::<SessionsHistory>(params).await?;
        {
            let mut transcript = lock(&self.transcript);
            if transcript.first_turn() == Some(before) {
                transcript.add_history(history);
            }
        }
        self.refresh.notify_one();
        Ok(())
    }

    pub fn close(&self) {
        self.task.abort();
    }
}

impl Drop for SessionLink {
    fn drop(&mut self) {
        self.task.abort();
    }
}

async fn follow(
    mut feed: Subscription,
    transcript: Arc<Mutex<Transcript>>,
    refresh: Arc<Notify>,
    listener: Arc<dyn SessionListener>,
) {
    let mut outline = Outline::default();
    let mut pending: Option<Changed> = None;
    let mut shown = Instant::now();
    loop {
        tokio::select! {
            item = feed.recv() => match item {
                None => return,
                Some(Err(err)) => listener.on_failure(err.into()),
                Some(Ok(value)) => {
                    if let Ok(event) = serde_json::from_value::<TranscriptEvent>(value) {
                        let changed = lock(&transcript).apply(event);
                        pending = Some(merged(pending.take(), changed));
                    }
                }
            },
            () = refresh.notified() => pending = Some(Changed::All),
            () = sleep_until(shown + FRAME), if pending.is_some() => {
                let changed = pending.take().unwrap_or(Changed::All);
                let update = {
                    let transcript = lock(&transcript);
                    let change = outline.update(&transcript, &changed);
                    TranscriptUpdate {
                        turns: change.turns,
                        removed: change.removed,
                        has_earlier: transcript.has_earlier,
                    }
                };
                listener.on_transcript(update);
                shown = Instant::now();
            }
        }
    }
}

fn merged(known: Option<Changed>, changed: Changed) -> Changed {
    match (known, changed) {
        (Some(Changed::Turns(mut known)), Changed::Turns(turns)) => {
            known.extend(turns);
            Changed::Turns(known)
        }
        (Some(Changed::All), _) | (_, Changed::All) => Changed::All,
        (None, changed) => changed,
    }
}

fn lock<T>(mutex: &Mutex<T>) -> MutexGuard<'_, T> {
    mutex.lock().unwrap_or_else(PoisonError::into_inner)
}
