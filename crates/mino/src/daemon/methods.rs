use std::path::PathBuf;
use std::sync::Arc;

use anyhow::Result;
use serde_json::Value;

use mino_proto::{
    AgentsList, AlertsDisable, AlertsEnable, DaemonStatus, FilesList, FilesRead, FilesRoot,
    FilesSearch, FoldersCreate, FoldersList, HostsList, Method, Ping, ProjectsAdd,
    ProjectsBranches, ProjectsRemove, PullRequestsCheck, RpcError, SessionsAnswer, SessionsArchive,
    SessionsBackgroundStop, SessionsChanges, SessionsDelete, SessionsHistory, SessionsPin,
    SessionsQueueCancel, SessionsQueueEdit, SessionsRead, SessionsRename, SessionsRevert,
    SessionsSend, SessionsStart, SessionsStep, SessionsStop, SessionsUncommitted, SessionsUndo,
    SessionsUndoPreview, SessionsUnread, SettingsUpdate, TailscaleDisable, TailscaleEnable,
    TerminalsClose, TerminalsList, TerminalsOpen, TerminalsResize, TerminalsWrite, UploadsAdd,
    UploadsRead,
};

use crate::daemon::{Daemon, files, git, projects, settings, tailnet};

pub async fn call(daemon: &Arc<Daemon>, method: &str, params: Value) -> Result<Value, RpcError> {
    match method {
        Ping::NAME => reply::<Ping>(Ok("pong".into())),
        DaemonStatus::NAME => reply::<DaemonStatus>(Ok(daemon.status.borrow().clone())),
        HostsList::NAME => reply::<HostsList>(Ok(tailnet::hosts(daemon).await?)),
        TailscaleEnable::NAME => {
            let params = params_of::<TailscaleEnable>(params)?;
            reply::<TailscaleEnable>(Ok(tailnet::enable(daemon, params).await?))
        }
        TailscaleDisable::NAME => reply::<TailscaleDisable>(Ok(tailnet::disable(daemon).await?)),
        SettingsUpdate::NAME => {
            let params = params_of::<SettingsUpdate>(params)?;
            reply::<SettingsUpdate>(settings::update(daemon, params).await)
        }
        AlertsEnable::NAME => {
            let phone = params_of::<AlertsEnable>(params)?;
            reply::<AlertsEnable>(daemon.phones.enable(phone).await)
        }
        AlertsDisable::NAME => {
            let params = params_of::<AlertsDisable>(params)?;
            reply::<AlertsDisable>(daemon.phones.disable(&params.key).await)
        }
        AgentsList::NAME => {
            let params = params_of::<AgentsList>(params)?;
            let folder = project_folder(daemon, params.project.as_deref()).map_err(failure)?;
            reply::<AgentsList>(Ok(daemon.catalogs.list(folder).await))
        }
        PullRequestsCheck::NAME => {
            daemon.sessions.request_pull_request_check();
            reply::<PullRequestsCheck>(Ok(()))
        }
        _ if method.starts_with("sessions/") => call_session(daemon, method, params).await,
        _ if method.starts_with("terminals/") => call_terminal(daemon, method, params).await,
        _ => call_files(daemon, method, params).await,
    }
}

async fn call_session(daemon: &Daemon, method: &str, params: Value) -> Result<Value, RpcError> {
    let sessions = &daemon.sessions;
    match method {
        SessionsStart::NAME => {
            let params = params_of::<SessionsStart>(params)?;
            reply::<SessionsStart>(sessions.start_once(params).await)
        }
        SessionsSend::NAME => {
            let params = params_of::<SessionsSend>(params)?;
            let session = sessions.get(&params.id).await.map_err(failure)?;
            reply::<SessionsSend>(session.send_once(params).await)
        }
        SessionsAnswer::NAME => {
            let params = params_of::<SessionsAnswer>(params)?;
            let session = sessions.get(&params.id).await.map_err(failure)?;
            reply::<SessionsAnswer>(session.answer(params.entry, params.answers).await)
        }
        SessionsStop::NAME => {
            let params = params_of::<SessionsStop>(params)?;
            let session = sessions.get(&params.id).await.map_err(failure)?;
            reply::<SessionsStop>(Ok(session.stop().await))
        }
        SessionsUndo::NAME => {
            let params = params_of::<SessionsUndo>(params)?;
            let session = sessions.get(&params.id).await.map_err(failure)?;
            reply::<SessionsUndo>(session.undo(params.turn, params.scope).await)
        }
        SessionsUndoPreview::NAME => {
            let params = params_of::<SessionsUndoPreview>(params)?;
            let session = sessions.get(&params.id).await.map_err(failure)?;
            reply::<SessionsUndoPreview>(session.preview_undo(params.turn).await)
        }
        SessionsRead::NAME => {
            let params = params_of::<SessionsRead>(params)?;
            let session = sessions.get(&params.id).await.map_err(failure)?;
            session.mark_read().await;
            reply::<SessionsRead>(Ok(()))
        }
        SessionsRename::NAME => {
            let params = params_of::<SessionsRename>(params)?;
            reply::<SessionsRename>(sessions.rename(&params.id, &params.title).await)
        }
        SessionsDelete::NAME => {
            let params = params_of::<SessionsDelete>(params)?;
            daemon.terminals.close_session(&params.id);
            reply::<SessionsDelete>(sessions.delete(&params.id).await)
        }
        SessionsStep::NAME => {
            let params = params_of::<SessionsStep>(params)?;
            let session = sessions.get(&params.id).await.map_err(failure)?;
            reply::<SessionsStep>(session.step(params.subagent.as_deref(), params.entry).await)
        }
        SessionsHistory::NAME => {
            let params = params_of::<SessionsHistory>(params)?;
            let session = sessions.get(&params.id).await.map_err(failure)?;
            reply::<SessionsHistory>(Ok(session.history(params.before).await))
        }
        SessionsChanges::NAME => {
            let params = params_of::<SessionsChanges>(params)?;
            let session = sessions.get(&params.id).await.map_err(failure)?;
            reply::<SessionsChanges>(session.changes(params.turn).await)
        }
        SessionsUncommitted::NAME => {
            let params = params_of::<SessionsUncommitted>(params)?;
            let session = sessions.get(&params.id).await.map_err(failure)?;
            reply::<SessionsUncommitted>(session.uncommitted().await)
        }
        _ => call_session_state(daemon, method, params).await,
    }
}

async fn call_session_state(
    daemon: &Daemon,
    method: &str,
    params: Value,
) -> Result<Value, RpcError> {
    let sessions = &daemon.sessions;
    match method {
        SessionsUnread::NAME => {
            let params = params_of::<SessionsUnread>(params)?;
            let session = sessions.get(&params.id).await.map_err(failure)?;
            if params.unread {
                session.mark_unread().await;
            } else {
                session.mark_read().await;
            }
            reply::<SessionsUnread>(Ok(()))
        }
        SessionsArchive::NAME => {
            let params = params_of::<SessionsArchive>(params)?;
            let session = sessions.get(&params.id).await.map_err(failure)?;
            if params.archived {
                session.archive().await;
                if daemon.terminals.list(&params.id).is_empty() {
                    sessions.clear_folder(&params.id).await;
                }
            } else {
                session.unarchive().await.map_err(failure)?;
            }
            reply::<SessionsArchive>(Ok(()))
        }
        SessionsBackgroundStop::NAME => {
            let params = params_of::<SessionsBackgroundStop>(params)?;
            let session = sessions.get(&params.id).await.map_err(failure)?;
            reply::<SessionsBackgroundStop>(session.stop_task(&params.task).await)
        }
        SessionsPin::NAME => {
            let params = params_of::<SessionsPin>(params)?;
            let session = sessions.get(&params.id).await.map_err(failure)?;
            if params.pinned {
                session.pin().await.map_err(failure)?;
            } else {
                session.unpin().await;
            }
            reply::<SessionsPin>(Ok(()))
        }
        SessionsQueueCancel::NAME => {
            let params = params_of::<SessionsQueueCancel>(params)?;
            let session = sessions.get(&params.id).await.map_err(failure)?;
            reply::<SessionsQueueCancel>(session.cancel_queued(&params.queued_id).await)
        }
        SessionsQueueEdit::NAME => {
            let params = params_of::<SessionsQueueEdit>(params)?;
            let session = sessions.get(&params.id).await.map_err(failure)?;
            reply::<SessionsQueueEdit>(session.edit_queued(&params.queued_id, params.draft).await)
        }
        SessionsRevert::NAME => {
            let params = params_of::<SessionsRevert>(params)?;
            let session = sessions.get(&params.id).await.map_err(failure)?;
            reply::<SessionsRevert>(session.revert(&params.paths).await)
        }
        _ => Err(unknown(method)),
    }
}

async fn call_terminal(daemon: &Daemon, method: &str, params: Value) -> Result<Value, RpcError> {
    let terminals = &daemon.terminals;
    match method {
        TerminalsOpen::NAME => {
            let params = params_of::<TerminalsOpen>(params)?;
            let session = daemon.sessions.get(&params.session).await;
            let folder = session.map_err(failure)?.folder().await.map_err(failure)?;
            let opened = terminals.open(&params.session, &folder, params.size);
            reply::<TerminalsOpen>(opened.await)
        }
        TerminalsList::NAME => {
            let params = params_of::<TerminalsList>(params)?;
            reply::<TerminalsList>(Ok(terminals.list(&params.session)))
        }
        TerminalsClose::NAME => {
            let params = params_of::<TerminalsClose>(params)?;
            reply::<TerminalsClose>(terminals.close(&params.id))
        }
        _ => call_in_order(daemon, method, params),
    }
}

pub fn call_in_order(daemon: &Daemon, method: &str, params: Value) -> Result<Value, RpcError> {
    let terminals = &daemon.terminals;
    match method {
        TerminalsWrite::NAME => {
            let params = params_of::<TerminalsWrite>(params)?;
            reply::<TerminalsWrite>(terminals.write(&params.id, &params.data))
        }
        TerminalsResize::NAME => {
            let params = params_of::<TerminalsResize>(params)?;
            reply::<TerminalsResize>(terminals.resize(&params.id, params.size))
        }
        _ => Err(unknown(method)),
    }
}

async fn call_files(daemon: &Daemon, method: &str, params: Value) -> Result<Value, RpcError> {
    match method {
        ProjectsAdd::NAME => {
            let params = params_of::<ProjectsAdd>(params)?;
            reply::<ProjectsAdd>(daemon.projects.add(&params.path).await)
        }
        ProjectsRemove::NAME => {
            let params = params_of::<ProjectsRemove>(params)?;
            reply::<ProjectsRemove>(daemon.sessions.remove_project(&params.id).await)
        }
        ProjectsBranches::NAME => {
            let params = params_of::<ProjectsBranches>(params)?;
            let folder = daemon.projects.folder(&params.id).map_err(failure)?;
            reply::<ProjectsBranches>(git::branches(&folder).await)
        }
        FoldersList::NAME => {
            let params = params_of::<FoldersList>(params)?;
            reply::<FoldersList>(projects::list_folder(params.path).await)
        }
        FoldersCreate::NAME => {
            let params = params_of::<FoldersCreate>(params)?;
            reply::<FoldersCreate>(projects::create_folder(&params.parent, &params.name).await)
        }
        FilesSearch::NAME => {
            let params = params_of::<FilesSearch>(params)?;
            let folder = files_folder(daemon, &params.root).await.map_err(failure)?;
            reply::<FilesSearch>(files::search(folder, &params.query).await)
        }
        FilesList::NAME => {
            let params = params_of::<FilesList>(params)?;
            let folder = files_folder(daemon, &params.root).await.map_err(failure)?;
            reply::<FilesList>(files::list(folder).await)
        }
        FilesRead::NAME => {
            let params = params_of::<FilesRead>(params)?;
            let folder = files_folder(daemon, &params.root).await.map_err(failure)?;
            reply::<FilesRead>(files::read(folder, params.path).await)
        }
        UploadsAdd::NAME => {
            let params = params_of::<UploadsAdd>(params)?;
            reply::<UploadsAdd>(daemon.uploads.add(params).await)
        }
        UploadsRead::NAME => {
            let params = params_of::<UploadsRead>(params)?;
            reply::<UploadsRead>(daemon.uploads.read(&params.id).await)
        }
        _ => Err(unknown(method)),
    }
}

pub fn params_of<M: Method>(params: Value) -> Result<M::Params, RpcError> {
    serde_json::from_value(params)
        .map_err(|err| RpcError::new(RpcError::INVALID_PARAMS, err.to_string()))
}

pub fn output<M: Method>(value: &M::Output) -> Value {
    serde_json::to_value(value).expect("method outputs always serialize")
}

fn project_folder(daemon: &Daemon, project: Option<&str>) -> Result<PathBuf> {
    match project {
        Some(project) => daemon.projects.folder(project),
        None => projects::home(),
    }
}

async fn files_folder(daemon: &Daemon, root: &FilesRoot) -> Result<PathBuf> {
    match root {
        FilesRoot::Project { id } => daemon.projects.folder(id),
        FilesRoot::Session { id } => daemon.sessions.get(id).await?.readable_folder().await,
    }
}

fn reply<M: Method>(outcome: Result<M::Output>) -> Result<Value, RpcError> {
    outcome.map(|value| output::<M>(&value)).map_err(failure)
}

#[expect(
    clippy::needless_pass_by_value,
    reason = "map_err hands the error over by value"
)]
fn failure(err: anyhow::Error) -> RpcError {
    RpcError::new(RpcError::INTERNAL_ERROR, format!("{err:#}"))
}

fn unknown(method: &str) -> RpcError {
    RpcError::new(
        RpcError::METHOD_NOT_FOUND,
        format!("unknown method: {method}"),
    )
}
