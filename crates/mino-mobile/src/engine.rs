use std::future::Future;
use std::net::IpAddr;
use std::path::PathBuf;
use std::sync::Arc;
use std::time::Duration;

use base64::Engine;
use base64::engine::general_purpose::STANDARD;
use tokio::runtime::{Handle, Runtime};
use tokio::sync::watch;
use tokio::task::JoinHandle;

use mino_client::{Hosts, HostsConfig, KnownHost, LOCAL_HOST, Link, Paths, inbox};
use mino_proto::{
    Attachment, Peer, ProjectParams, ProjectsBranches, Session, SessionStatus, SessionsStart,
    SessionsStartParams, UploadsAdd, UploadsAddParams,
};

use crate::error::CoreError;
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
    pub local_home: Option<String>,
}

#[uniffi::export(with_foreign)]
pub trait HomeListener: Send + Sync {
    fn on_home(&self, home: Home);
}

#[derive(Debug, uniffi::Object)]
pub struct Core {
    hosts: Arc<Hosts>,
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
        let home = config
            .local_home
            .as_ref()
            .map_or(data.clone(), PathBuf::from);
        let hosts = {
            let _entered = runtime.enter();
            Hosts::open(HostsConfig {
                paths: Paths::at(home),
                client: Peer {
                    name: config.client_name,
                    version: config.client_version,
                },
                cache: Some(data.join(HOSTS_FILE)),
                has_local: config.local_home.is_some(),
            })
        };
        Ok(Self {
            hosts: Arc::new(hosts),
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
        let opened = SessionLink::open(link, self.runtime.handle().clone(), session, listener);
        Ok(Arc::new(opened))
    }

    pub async fn add_computer(&self, address: String) -> Result<String, CoreError> {
        let address: IpAddr = address
            .trim()
            .parse()
            .map_err(|_| CoreError::InvalidAddress)?;
        let hosts = Arc::clone(&self.hosts);
        run(self.runtime.handle(), async move {
            Ok(hosts.add(address).await?.id)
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

impl Core {
    fn link(&self, host: &str) -> Result<Arc<Link>, CoreError> {
        self.hosts.link(host).ok_or(CoreError::UnknownComputer)
    }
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

fn home_of(hosts: &[KnownHost]) -> Home {
    Home {
        computers: hosts.iter().map(computer_of).collect(),
        sections: inbox(hosts),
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
    }
}
