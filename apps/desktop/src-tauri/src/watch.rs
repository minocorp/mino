use std::collections::HashMap;
use std::sync::{Mutex, MutexGuard, PoisonError};
use std::time::Duration;

use tauri::async_runtime::JoinHandle;
use tauri::{AppHandle, Manager, Runtime};

use mino_client::{Connection, Endpoint, Error, Notifications, Paths, VERSION};
use mino_proto::{
    DaemonStop, EVENT, Event, Peer, Session, SessionStatus, Subscribe, SubscribeParams, Topic,
};

use crate::alerts::{self, Alerts};
use crate::attention::{Attention, WatchedHost};

pub const LOCAL_HOST: &str = "local";

const RETRY_MIN: Duration = Duration::from_millis(500);
const RETRY_MAX: Duration = Duration::from_secs(10);
const CLIENT_NAME: &str = "mino-desktop";

#[derive(Debug, Default)]
pub struct Watch {
    hosts: Mutex<HashMap<String, Watching>>,
}

#[derive(Debug)]
struct Watching {
    host: WatchedHost,
    task: JoinHandle<()>,
}

#[derive(Debug, Clone, Copy)]
enum Start {
    SpawnIfNeeded,
    Open,
}

#[derive(Debug)]
enum Ended {
    Closed,
    Restarted,
}

impl Watch {
    pub fn start_local<R: Runtime>(&self, app: &AppHandle<R>) {
        let host = WatchedHost {
            id: LOCAL_HOST.into(),
            name: "This computer".into(),
            endpoint: LOCAL_HOST.into(),
        };
        let task = spawn_watch(app, host.id.clone(), Start::SpawnIfNeeded);
        self.hosts()
            .insert(host.id.clone(), Watching { host, task });
    }

    pub fn set<R: Runtime>(&self, app: &AppHandle<R>, wanted: Vec<WatchedHost>) {
        let mut hosts = self.hosts();
        let gone: Vec<String> = hosts
            .keys()
            .filter(|id| !wanted.iter().any(|host| &host.id == *id))
            .cloned()
            .collect();
        for id in gone {
            if let Some(watching) = hosts.remove(&id) {
                watching.task.abort();
            }
            lock(&app.state::<Mutex<Attention>>()).forget(&id);
        }
        for host in wanted {
            if let Some(watching) = hosts.get_mut(&host.id)
                && watching.host.endpoint == host.endpoint
            {
                watching.host = host;
                continue;
            }
            if let Some(watching) = hosts.remove(&host.id) {
                watching.task.abort();
            }
            let task = spawn_watch(app, host.id.clone(), Start::Open);
            hosts.insert(host.id.clone(), Watching { host, task });
        }
    }

    fn host(&self, id: &str) -> Option<WatchedHost> {
        self.hosts().get(id).map(|watching| watching.host.clone())
    }

    fn hosts(&self) -> MutexGuard<'_, HashMap<String, Watching>> {
        lock(&self.hosts)
    }
}

pub fn peer() -> Peer {
    Peer {
        name: CLIENT_NAME.into(),
        version: VERSION.into(),
    }
}

fn spawn_watch<R: Runtime>(app: &AppHandle<R>, id: String, start: Start) -> JoinHandle<()> {
    let app = app.clone();
    tauri::async_runtime::spawn(async move {
        let mut start = start;
        let mut delay = RETRY_MIN;
        loop {
            if let Ok(ended) = follow(&app, &id, start).await {
                delay = RETRY_MIN;
                if matches!(ended, Ended::Restarted) {
                    continue;
                }
            }
            start = Start::Open;
            tokio::time::sleep(delay).await;
            delay = (delay * 2).min(RETRY_MAX);
        }
    })
}

async fn follow<R: Runtime>(app: &AppHandle<R>, id: &str, start: Start) -> Result<Ended, Error> {
    let paths = app.state::<Paths>().inner().clone();
    let endpoint: Endpoint = app
        .state::<Watch>()
        .host(id)
        .map_or_else(|| LOCAL_HOST.into(), |host| host.endpoint)
        .parse()?;
    let (connection, mut notifications) = match start {
        Start::SpawnIfNeeded => mino_client::open_or_spawn(&paths, &peer()).await?,
        Start::Open => Connection::open(endpoint, &paths, peer()).await?,
    };
    let topic = SubscribeParams {
        topic: Topic::Sessions,
    };
    let subscribed = connection.request::<Subscribe>(&topic).await?;
    let is_outdated = id == LOCAL_HOST && is_older(&connection.daemon().version, VERSION);
    let mut sessions: Vec<Session> =
        serde_json::from_value(subscribed.value).map_err(Error::InvalidOutput)?;
    loop {
        see(app, id, &sessions);
        if is_outdated && is_idle(&sessions) {
            restart_daemon(&connection, &paths).await?;
            return Ok(Ended::Restarted);
        }
        let Some(next) = next_sessions(&mut notifications, subscribed.subscription).await else {
            return Ok(Ended::Closed);
        };
        sessions = next;
    }
}

fn see<R: Runtime>(app: &AppHandle<R>, id: &str, sessions: &[Session]) {
    let Some(host) = app.state::<Watch>().host(id) else {
        return;
    };
    let attention = app.state::<Mutex<Attention>>();
    let (alerts, waiting) = {
        let mut attention = lock(&attention);
        (attention.observe(&host, sessions), attention.waiting())
    };
    app.state::<Alerts>().deliver(app, alerts);
    alerts::show_waiting(app, waiting);
}

async fn next_sessions(
    notifications: &mut Notifications,
    subscription: u64,
) -> Option<Vec<Session>> {
    while let Some(notification) = notifications.recv().await {
        if notification.method != EVENT {
            continue;
        }
        let Ok(event) = serde_json::from_value::<Event>(notification.params) else {
            continue;
        };
        if event.subscription != subscription {
            continue;
        }
        if let Ok(sessions) = serde_json::from_value(event.value) {
            return Some(sessions);
        }
    }
    None
}

pub async fn restart_local(paths: &Paths) -> Result<(), Error> {
    if let Ok((connection, _)) = Connection::open(Endpoint::Local, paths, peer()).await {
        stop_daemon(&connection, paths).await?;
    }
    mino_client::open_or_spawn(paths, &peer()).await.map(drop)
}

async fn restart_daemon(connection: &Connection, paths: &Paths) -> Result<(), Error> {
    stop_daemon(connection, paths).await?;
    mino_client::spawn_daemon(&mino_client::daemon_executable().map_err(Error::Spawn)?)
}

async fn stop_daemon(connection: &Connection, paths: &Paths) -> Result<(), Error> {
    match connection.request::<DaemonStop>(&()).await {
        Ok(()) | Err(Error::Closed) => {}
        Err(err) => return Err(err),
    }
    mino_client::wait_until_stopped(paths, &peer()).await
}

fn is_idle(sessions: &[Session]) -> bool {
    sessions
        .iter()
        .all(|session| session.status != SessionStatus::Working)
}

fn is_older(version: &str, than: &str) -> bool {
    let parts = |text: &str| -> Option<Vec<u64>> {
        text.split('.').map(|part| part.parse().ok()).collect()
    };
    match (parts(version), parts(than)) {
        (Some(version), Some(than)) => version < than,
        _ => false,
    }
}

fn lock<T>(mutex: &Mutex<T>) -> MutexGuard<'_, T> {
    mutex.lock().unwrap_or_else(PoisonError::into_inner)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn versions_compare_by_number() {
        assert!(is_older("0.9.0", "0.10.0"));
        assert!(!is_older("0.10.0", "0.10.0"));
        assert!(!is_older("1.0.0", "0.10.0"));
    }

    #[test]
    fn unreadable_versions_are_never_older() {
        assert!(!is_older("dev", "0.1.0"));
    }
}
