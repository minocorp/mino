use std::future::Future;
use std::path::{Path, PathBuf};
use std::sync::Arc;
use std::time::Duration;

use base64::Engine;
use base64::engine::general_purpose::STANDARD;
use tokio::runtime::{Handle, Runtime};
use tokio::sync::watch;
use tokio::task::JoinHandle;

use mino_client::{
    Connection, Endpoint, Error, Hosts, HostsConfig, KnownHost, LOCAL_HOST, Link, Paths, VERSION,
    archived, inbox, open_or_spawn, wait_until_stopped,
};
use mino_proto::{
    AgentCatalog, AgentsList, AgentsListParams, AlertsDisable, AlertsDisableParams, AlertsEnable,
    Attachment, DaemonStop, Deleted, FileMatch, FilesRoot, FilesSearch, FilesSearchParams, Folder,
    FoldersCreate, FoldersCreateParams, FoldersList, FoldersListParams, MachineSettings, Method,
    Peer, Phone, Project, ProjectParams, ProjectsAdd, ProjectsAddParams, ProjectsBranches,
    ProjectsRemove, PullRequestsCheck, Session, SessionParams, SessionStatus, SessionsArchive,
    SessionsArchiveParams, SessionsDelete, SessionsPin, SessionsPinParams, SessionsRead,
    SessionsRename, SessionsRenameParams, SessionsStart, SessionsStartParams, SessionsUnread,
    SessionsUnreadParams, SettingsChange, SettingsUpdate, TailscaleDisable, TailscaleEnable,
    TailscaleEnableParams, UploadsAdd, UploadsAddParams,
};

use crate::error::CoreError;
use crate::machine::{MachineListener, Tailnet, follow_machine};
use crate::records::{Computer, Home, StartRequest};
use crate::session::{SessionLink, SessionListener};

const HOSTS_FILE: &str = "hosts.json";
const HOME_SETTLE: Duration = Duration::from_millis(50);
const WORKER_THREADS: usize = 2;

#[derive(Debug, Clone, uniffi::Record)]
pub struct CoreConfig {
    pub data_dir: String,
    pub client_name: String,
    pub client_version: String,
    pub local: LocalDaemon,
}

#[derive(Debug, Clone, PartialEq, Eq, uniffi::Enum)]
pub enum LocalDaemon {
    Absent,
    Standard,
    At { home: String },
}

#[uniffi::export(with_foreign)]
pub trait HomeListener: Send + Sync {
    fn on_home(&self, home: Home);
}

#[derive(Debug, uniffi::Object)]
pub struct Core {
    hosts: Arc<Hosts>,
    paths: Paths,
    client: Peer,
    runtime: Runtime,
}

#[derive(Debug, uniffi::Object)]
pub struct Watch {
    task: JoinHandle<()>,
}

#[uniffi::export]
impl Core {
    #[uniffi::constructor]
    pub fn new(config: CoreConfig) -> Result<Self, CoreError> {
        let runtime = tokio::runtime::Builder::new_multi_thread()
            .worker_threads(WORKER_THREADS)
            .thread_name("mino-core")
            .enable_all()
            .build()
            .map_err(|err| CoreError::Rejected {
                message: err.to_string(),
            })?;
        let data = PathBuf::from(&config.data_dir);
        let _ = std::fs::create_dir_all(&data);
        let paths = local_paths(&config.local, &data)?;
        let client = Peer {
            name: config.client_name,
            version: config.client_version,
        };
        let hosts = {
            let _entered = runtime.enter();
            Hosts::open(HostsConfig {
                paths: paths.clone(),
                client: client.clone(),
                cache: Some(data.join(HOSTS_FILE)),
                has_local: config.local != LocalDaemon::Absent,
            })
        };
        Ok(Self {
            hosts: Arc::new(hosts),
            paths,
            client,
            runtime,
        })
    }

    pub fn watch_home(&self, listener: Arc<dyn HomeListener>) -> Arc<Watch> {
        let task = self
            .runtime
            .spawn(follow_home(self.hosts.watch(), listener));
        Arc::new(Watch { task })
    }

    pub fn open_session(
        &self,
        host: &str,
        session: String,
        listener: Arc<dyn SessionListener>,
    ) -> Result<Arc<SessionLink>, CoreError> {
        let link = self.link(host)?;
        let runtime = self.runtime.handle().clone();
        let opened = SessionLink::open(link, runtime, session, None, listener);
        Ok(Arc::new(opened))
    }

    pub fn open_subagent(
        &self,
        host: &str,
        session: String,
        subagent: String,
        listener: Arc<dyn SessionListener>,
    ) -> Result<Arc<SessionLink>, CoreError> {
        let link = self.link(host)?;
        let runtime = self.runtime.handle().clone();
        let opened = SessionLink::open(link, runtime, session, Some(subagent), listener);
        Ok(Arc::new(opened))
    }

    pub async fn add_computer(&self, address: String) -> Result<String, CoreError> {
        let hosts = Arc::clone(&self.hosts);
        run(self.runtime.handle(), async move {
            Ok(hosts.add(&address).await?.id)
        })
        .await
    }

    pub async fn start_local(&self) -> Result<(), CoreError> {
        let paths = self.paths.clone();
        let client = self.client.clone();
        let hosts = Arc::clone(&self.hosts);
        run(self.runtime.handle(), async move {
            open_or_spawn(&paths, &client).await?;
            hosts.nudge();
            Ok(())
        })
        .await
    }

    pub fn remove_computer(&self, host: &str) {
        self.hosts.remove(host);
    }

    pub fn resume(&self) {
        self.hosts.nudge();
    }

    pub async fn suspend(&self) {
        let hosts = Arc::clone(&self.hosts);
        let _ = run(self.runtime.handle(), async move {
            hosts.save().await;
            Ok(())
        })
        .await;
    }

    pub async fn start_session(
        &self,
        host: String,
        request: StartRequest,
    ) -> Result<Session, CoreError> {
        let link = self.link(&host)?;
        let params = SessionsStartParams {
            key: Some(request.key),
            project: request.project,
            checkout: request.checkout,
            choice: request.choice,
            draft: request.draft,
        };
        run(self.runtime.handle(), async move {
            Ok(link.request::<SessionsStart>(&params).await?)
        })
        .await
    }

    pub async fn branches(&self, host: String, project: String) -> Result<Vec<String>, CoreError> {
        let link = self.link(&host)?;
        let params = ProjectParams { id: project };
        run(self.runtime.handle(), async move {
            Ok(link.request::<ProjectsBranches>(&params).await?)
        })
        .await
    }

    pub async fn upload(
        &self,
        host: String,
        name: String,
        media_type: String,
        data: Vec<u8>,
    ) -> Result<Attachment, CoreError> {
        let link = self.link(&host)?;
        run(self.runtime.handle(), async move {
            let params = UploadsAddParams {
                name,
                media_type,
                data: STANDARD.encode(data),
            };
            Ok(link.request::<UploadsAdd>(&params).await?)
        })
        .await
    }
}

#[uniffi::export]
impl Core {
    pub fn watch_machine(
        &self,
        host: &str,
        listener: Arc<dyn MachineListener>,
    ) -> Result<Arc<Watch>, CoreError> {
        let link = self.link(host)?;
        let task = self.runtime.spawn(follow_machine(link, listener));
        Ok(Arc::new(Watch { task }))
    }

    pub async fn restart_local(&self) -> Result<(), CoreError> {
        let paths = self.paths.clone();
        let client = self.client.clone();
        let hosts = Arc::clone(&self.hosts);
        run(self.runtime.handle(), async move {
            stop_local(&paths, &client).await?;
            open_or_spawn(&paths, &client).await?;
            hosts.nudge();
            Ok(())
        })
        .await
    }

    pub fn log_file(&self) -> String {
        self.paths.log_file().display().to_string()
    }

    pub async fn add_project(&self, host: String, path: String) -> Result<Project, CoreError> {
        self.request::<ProjectsAdd>(&host, ProjectsAddParams { path })
            .await
    }

    pub async fn remove_project(&self, computer: String, project: String) -> Result<(), CoreError> {
        self.request::<ProjectsRemove>(&computer, ProjectParams { id: project })
            .await
    }

    pub async fn check_pull_requests(&self, computer: String) -> Result<(), CoreError> {
        self.request::<PullRequestsCheck>(&computer, ()).await
    }

    pub async fn home_folder(&self, host: String) -> Result<Folder, CoreError> {
        self.request::<FoldersList>(&host, FoldersListParams { path: None })
            .await
    }

    pub async fn folder(&self, host: String, path: String) -> Result<Folder, CoreError> {
        let params = FoldersListParams { path: Some(path) };
        self.request::<FoldersList>(&host, params).await
    }

    pub async fn create_folder(
        &self,
        host: String,
        parent: String,
        name: String,
    ) -> Result<Folder, CoreError> {
        let params = FoldersCreateParams { parent, name };
        self.request::<FoldersCreate>(&host, params).await
    }

    pub async fn agents(
        &self,
        host: String,
        project: Option<String>,
    ) -> Result<Vec<AgentCatalog>, CoreError> {
        let params = AgentsListParams { project };
        self.request::<AgentsList>(&host, params).await
    }

    pub async fn search_files(
        &self,
        host: String,
        root: FilesRoot,
        query: String,
    ) -> Result<Vec<FileMatch>, CoreError> {
        let params = FilesSearchParams { root, query };
        self.request::<FilesSearch>(&host, params).await
    }

    pub async fn rename_session(
        &self,
        host: String,
        session: String,
        title: String,
    ) -> Result<(), CoreError> {
        let params = SessionsRenameParams { id: session, title };
        self.request::<SessionsRename>(&host, params).await
    }

    pub async fn delete_session(
        &self,
        host: String,
        session: String,
    ) -> Result<Deleted, CoreError> {
        self.request::<SessionsDelete>(&host, SessionParams { id: session })
            .await
    }

    pub async fn mark_read(&self, host: String, session: String) -> Result<(), CoreError> {
        self.request::<SessionsRead>(&host, SessionParams { id: session })
            .await
    }

    pub async fn mark_unread(&self, host: String, session: String) -> Result<(), CoreError> {
        let params = SessionsUnreadParams {
            id: session,
            unread: true,
        };
        self.request::<SessionsUnread>(&host, params).await
    }

    pub async fn archive(&self, host: String, session: String) -> Result<(), CoreError> {
        let params = SessionsArchiveParams {
            id: session,
            archived: true,
        };
        self.request::<SessionsArchive>(&host, params).await
    }

    pub async fn unarchive(&self, host: String, session: String) -> Result<(), CoreError> {
        let params = SessionsArchiveParams {
            id: session,
            archived: false,
        };
        self.request::<SessionsArchive>(&host, params).await
    }

    pub async fn pin(&self, host: String, session: String) -> Result<(), CoreError> {
        let params = SessionsPinParams {
            id: session,
            pinned: true,
        };
        self.request::<SessionsPin>(&host, params).await
    }

    pub async fn unpin(&self, host: String, session: String) -> Result<(), CoreError> {
        let params = SessionsPinParams {
            id: session,
            pinned: false,
        };
        self.request::<SessionsPin>(&host, params).await
    }

    pub async fn update_settings(
        &self,
        host: String,
        change: SettingsChange,
    ) -> Result<MachineSettings, CoreError> {
        self.request::<SettingsUpdate>(&host, change).await
    }

    pub async fn enable_alerts(&self, host: String, phone: Phone) -> Result<(), CoreError> {
        self.request::<AlertsEnable>(&host, phone).await
    }

    pub async fn disable_alerts(&self, host: String, key: String) -> Result<(), CoreError> {
        let params = AlertsDisableParams { key };
        self.request::<AlertsDisable>(&host, params).await
    }

    pub async fn enable_tailscale(&self, host: String) -> Result<Tailnet, CoreError> {
        let params = TailscaleEnableParams { owners: None };
        let status = self.request::<TailscaleEnable>(&host, params).await?;
        Ok(status.into())
    }

    pub async fn disable_tailscale(&self, host: String) -> Result<Tailnet, CoreError> {
        let status = self.request::<TailscaleDisable>(&host, ()).await?;
        Ok(status.into())
    }
}

#[uniffi::export]
pub fn core_version() -> String {
    VERSION.to_owned()
}

impl Core {
    pub(crate) fn link(&self, host: &str) -> Result<Arc<Link>, CoreError> {
        self.hosts.link(host).ok_or(CoreError::UnknownComputer)
    }

    pub(crate) fn handle(&self) -> &Handle {
        self.runtime.handle()
    }

    pub(crate) async fn request<M>(
        &self,
        host: &str,
        params: M::Params,
    ) -> Result<M::Output, CoreError>
    where
        M: Method + 'static,
        M::Params: Send + Sync + 'static,
        M::Output: Send + 'static,
    {
        let link = self.link(host)?;
        run(self.runtime.handle(), async move {
            Ok(link.request::<M>(&params).await?)
        })
        .await
    }
}

async fn stop_local(paths: &Paths, client: &Peer) -> Result<(), CoreError> {
    let Ok((connection, _notifications)) =
        Connection::open(Endpoint::Local, paths, client.clone()).await
    else {
        return Ok(());
    };
    match connection.request::<DaemonStop>(&()).await {
        Ok(()) | Err(Error::Closed) => {}
        Err(err) => return Err(err.into()),
    }
    Ok(wait_until_stopped(paths, client).await?)
}

#[uniffi::export]
impl Watch {
    pub fn cancel(&self) {
        self.task.abort();
    }
}

impl Drop for Watch {
    fn drop(&mut self) {
        self.task.abort();
    }
}

pub(crate) async fn run<T, F>(runtime: &Handle, work: F) -> Result<T, CoreError>
where
    T: Send + 'static,
    F: Future<Output = Result<T, CoreError>> + Send + 'static,
{
    runtime.spawn(work).await.unwrap_or(Err(CoreError::Offline))
}

async fn follow_home(mut hosts: watch::Receiver<Vec<KnownHost>>, listener: Arc<dyn HomeListener>) {
    loop {
        let home = home_of(&hosts.borrow_and_update());
        listener.on_home(home);
        if hosts.changed().await.is_err() {
            return;
        }
        tokio::time::sleep(HOME_SETTLE).await;
    }
}

fn local_paths(local: &LocalDaemon, data: &Path) -> Result<Paths, CoreError> {
    match local {
        LocalDaemon::Absent => Ok(Paths::at(data.to_path_buf())),
        LocalDaemon::At { home } => Ok(Paths::at(PathBuf::from(home))),
        LocalDaemon::Standard => Paths::resolve().map_err(|err| CoreError::Rejected {
            message: err.to_string(),
        }),
    }
}

fn home_of(hosts: &[KnownHost]) -> Home {
    Home {
        computers: hosts.iter().map(computer_of).collect(),
        sections: inbox(hosts),
        archived: archived(hosts),
    }
}

fn computer_of(host: &KnownHost) -> Computer {
    let working = host
        .sessions
        .iter()
        .filter(|session| session.status == SessionStatus::Working)
        .count();
    Computer {
        id: host.id.clone(),
        name: host.name.clone(),
        os: host.os.clone(),
        is_local: host.id == LOCAL_HOST,
        state: host.state,
        seen_at_ms: host.seen_at_ms,
        working: u32::try_from(working).unwrap_or(u32::MAX),
        projects: host.projects.clone(),
        agents: host.agents.clone(),
        limits: host.limits.clone(),
    }
}
