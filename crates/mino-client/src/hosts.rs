use std::collections::BTreeSet;
use std::net::IpAddr;
use std::path::PathBuf;
use std::sync::{Arc, Mutex, MutexGuard, PoisonError, Weak};
use std::time::{Duration, SystemTime, UNIX_EPOCH};

use serde::de::DeserializeOwned;
use serde::{Deserialize, Serialize};
use tokio::sync::{Notify, watch};
use tokio::task::JoinHandle;

use mino_proto::{
    AgentCatalog, AgentLimits, AgentsList, AgentsListParams, Host, HostsList, Peer, Project,
    Session, Status, Topic,
};

use crate::connection::Connection;
use crate::endpoint::Endpoint;
use crate::error::Error;
use crate::link::{FeedItem, Link, LinkState};
use crate::paths::Paths;

pub const LOCAL_HOST: &str = "local";

const DISCOVER_INTERVAL: Duration = Duration::from_secs(30);
const SAVE_DELAY: Duration = Duration::from_secs(1);
const FORGET_AFTER_MS: u64 = 30 * 24 * 60 * 60 * 1000;
const CACHE_VERSION: u32 = 1;

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct KnownHost {
    pub id: String,
    pub node: Option<String>,
    pub name: String,
    pub os: Option<String>,
    pub endpoint: Endpoint,
    pub state: LinkState,
    pub seen_at_ms: u64,
    pub sessions: Vec<Session>,
    pub projects: Vec<Project>,
    pub agents: Vec<AgentCatalog>,
    pub limits: Vec<AgentLimits>,
}

#[derive(Debug, Clone)]
pub struct HostsConfig {
    pub paths: Paths,
    pub client: Peer,
    pub cache: Option<PathBuf>,
    pub has_local: bool,
}

#[derive(Debug)]
pub struct Hosts {
    inner: Arc<Inner>,
    tasks: Vec<JoinHandle<()>>,
}

impl Hosts {
    pub fn open(config: HostsConfig) -> Self {
        let cache = config
            .cache
            .as_ref()
            .map_or_else(Cache::default, Cache::load);
        let inner = Arc::new(Inner {
            joined: Mutex::new(Vec::new()),
            ignored: Mutex::new(cache.ignored),
            view: watch::Sender::new(Vec::new()),
            saving: Notify::new(),
            config,
        });
        let oldest = now_ms().saturating_sub(FORGET_AFTER_MS);
        let mut saved: Vec<SavedHost> = cache
            .hosts
            .into_iter()
            .filter(|host| host.id != LOCAL_HOST && host.seen_at_ms > oldest)
            .collect();
        if inner.config.has_local {
            saved.insert(0, SavedHost::local());
        }
        for host in saved {
            if let Ok(endpoint) = host.endpoint.parse() {
                inner.join(host.into_known(endpoint));
            }
        }
        let tasks = vec![
            tokio::spawn(discover_now_and_then(Arc::clone(&inner))),
            tokio::spawn(save_when_asked(Arc::clone(&inner))),
        ];
        Self { inner, tasks }
    }

    pub fn watch(&self) -> watch::Receiver<Vec<KnownHost>> {
        self.inner.view.subscribe()
    }

    pub fn link(&self, id: &str) -> Option<Arc<Link>> {
        lock(&self.inner.joined)
            .iter()
            .find(|joined| joined.host.id == id)
            .map(|joined| Arc::clone(&joined.link))
    }

    pub async fn add(&self, name_or_address: &str) -> Result<KnownHost, Error> {
        let endpoint = Endpoint::resolve(name_or_address).await?;
        let config = &self.inner.config;
        let (connection, _) =
            Connection::open(endpoint, &config.paths, config.client.clone()).await?;
        let listed = connection.request::<HostsList>(&()).await?;
        let own = listed
            .iter()
            .find(|host| host.is_self)
            .cloned()
            .ok_or(Error::Closed)?;
        lock(&self.inner.ignored).remove(&own.node);
        let id = self.inner.welcome_own(&own, endpoint);
        for host in listed.into_iter().filter(|host| !host.is_self) {
            self.inner.welcome(&id, host);
        }
        self.inner.saving.notify_one();
        self.inner.known(&id).ok_or(Error::Closed)
    }

    pub fn remove(&self, id: &str) {
        let removed = {
            let mut joined = lock(&self.inner.joined);
            let index = joined
                .iter()
                .position(|joined| joined.host.id == id && id != LOCAL_HOST);
            index.map(|index| joined.remove(index))
        };
        let Some(removed) = removed else {
            return;
        };
        if let Some(node) = &removed.host.node {
            lock(&self.inner.ignored).insert(node.clone());
        }
        self.inner.publish();
        self.inner.saving.notify_one();
    }

    pub fn nudge(&self) {
        for joined in lock(&self.inner.joined).iter() {
            joined.link.nudge();
        }
    }

    pub async fn save(&self) {
        self.inner.save().await;
    }
}

impl Drop for Hosts {
    fn drop(&mut self) {
        for task in &self.tasks {
            task.abort();
        }
    }
}

#[derive(Debug)]
struct Inner {
    config: HostsConfig,
    joined: Mutex<Vec<Joined>>,
    ignored: Mutex<BTreeSet<String>>,
    view: watch::Sender<Vec<KnownHost>>,
    saving: Notify,
}

#[derive(Debug)]
struct Joined {
    host: KnownHost,
    link: Arc<Link>,
    follower: JoinHandle<()>,
}

impl Drop for Joined {
    fn drop(&mut self) {
        self.follower.abort();
    }
}

impl Inner {
    fn join(self: &Arc<Self>, host: KnownHost) {
        let link = Arc::new(Link::start(
            host.endpoint,
            self.config.paths.clone(),
            self.config.client.clone(),
        ));
        let follower = tokio::spawn(follow(
            Arc::downgrade(self),
            host.id.clone(),
            Arc::clone(&link),
        ));
        lock(&self.joined).push(Joined {
            host,
            link,
            follower,
        });
        self.publish();
    }

    fn welcome_own(self: &Arc<Self>, own: &Host, endpoint: Endpoint) -> String {
        let known = lock(&self.joined)
            .iter()
            .find(|joined| joined.host.node.as_deref() == Some(own.node.as_str()))
            .map(|joined| (joined.host.id.clone(), Arc::clone(&joined.link)));
        if let Some((id, link)) = known {
            link.move_to(endpoint);
            link.nudge();
            return id;
        }
        self.join(KnownHost {
            id: own.node.clone(),
            node: Some(own.node.clone()),
            name: own.name.clone(),
            os: Some(own.os.clone()),
            endpoint,
            state: LinkState::Connecting,
            seen_at_ms: now_ms(),
            sessions: Vec::new(),
            projects: Vec::new(),
            agents: Vec::new(),
            limits: Vec::new(),
        });
        own.node.clone()
    }

    fn welcome(self: &Arc<Self>, from: &str, host: Host) {
        if host.is_self {
            self.change(from, |known| {
                known.name = host.name;
                known.os = Some(host.os);
                known.node = Some(host.node);
            });
            return;
        }
        let Some(address) = tailnet_address(&host) else {
            return;
        };
        let known = lock(&self.joined)
            .iter()
            .find(|joined| joined.host.node.as_deref() == Some(host.node.as_str()))
            .map(|joined| (joined.host.id.clone(), Arc::clone(&joined.link)));
        match known {
            Some((id, link)) => {
                if id != LOCAL_HOST {
                    link.move_to(Endpoint::Tailnet(address));
                }
                self.change(&id, |known| {
                    known.name = host.name;
                    known.os = Some(host.os);
                });
            }
            None if lock(&self.ignored).contains(&host.node) => {}
            None => {
                self.welcome_own(&host, Endpoint::Tailnet(address));
            }
        }
    }

    fn change(&self, id: &str, apply: impl FnOnce(&mut KnownHost)) {
        let is_changed = {
            let mut joined = lock(&self.joined);
            let Some(known) = joined.iter_mut().find(|joined| joined.host.id == id) else {
                return;
            };
            let before = known.host.clone();
            apply(&mut known.host);
            known.host.endpoint = known.link.endpoint();
            known.host != before
        };
        if is_changed {
            self.publish();
            self.saving.notify_one();
        }
    }

    fn known(&self, id: &str) -> Option<KnownHost> {
        lock(&self.joined)
            .iter()
            .find(|joined| joined.host.id == id)
            .map(|joined| joined.host.clone())
    }

    fn publish(&self) {
        let hosts = lock(&self.joined)
            .iter()
            .map(|joined| joined.host.clone())
            .collect();
        self.view.send_replace(hosts);
    }

    async fn discover(self: &Arc<Self>, id: String, link: Arc<Link>) {
        let Ok(listed) = link.request::<HostsList>(&()).await else {
            return;
        };
        for host in listed {
            self.welcome(&id, host);
        }
    }

    async fn save(&self) {
        let Some(path) = &self.config.cache else {
            return;
        };
        let cache = Cache {
            version: CACHE_VERSION,
            hosts: lock(&self.joined)
                .iter()
                .filter(|joined| joined.host.id != LOCAL_HOST)
                .map(|joined| SavedHost::from(&joined.host))
                .collect(),
            ignored: lock(&self.ignored).clone(),
        };
        let Ok(bytes) = serde_json::to_vec(&cache) else {
            return;
        };
        let staged = path.with_extension("tmp");
        if tokio::fs::write(&staged, bytes).await.is_ok() {
            let _ = tokio::fs::rename(&staged, path).await;
        }
    }
}

#[derive(Debug, Default, Serialize, Deserialize)]
struct Cache {
    version: u32,
    hosts: Vec<SavedHost>,
    #[serde(default)]
    ignored: BTreeSet<String>,
}

impl Cache {
    fn load(path: &PathBuf) -> Self {
        std::fs::read(path)
            .ok()
            .and_then(|bytes| serde_json::from_slice::<Self>(&bytes).ok())
            .filter(|cache| cache.version == CACHE_VERSION)
            .unwrap_or_default()
    }
}

#[derive(Debug, Serialize, Deserialize)]
struct SavedHost {
    id: String,
    node: Option<String>,
    name: String,
    os: Option<String>,
    endpoint: String,
    seen_at_ms: u64,
    sessions: Vec<Session>,
    projects: Vec<Project>,
    agents: Vec<AgentCatalog>,
}

impl SavedHost {
    fn local() -> Self {
        Self {
            id: LOCAL_HOST.into(),
            node: None,
            name: String::new(),
            os: None,
            endpoint: Endpoint::Local.to_string(),
            seen_at_ms: now_ms(),
            sessions: Vec::new(),
            projects: Vec::new(),
            agents: Vec::new(),
        }
    }

    fn into_known(self, endpoint: Endpoint) -> KnownHost {
        KnownHost {
            id: self.id,
            node: self.node,
            name: self.name,
            os: self.os,
            endpoint,
            state: LinkState::Connecting,
            seen_at_ms: self.seen_at_ms,
            sessions: self.sessions,
            projects: self.projects,
            agents: self.agents,
            limits: Vec::new(),
        }
    }
}

impl From<&KnownHost> for SavedHost {
    fn from(host: &KnownHost) -> Self {
        Self {
            id: host.id.clone(),
            node: host.node.clone(),
            name: host.name.clone(),
            os: host.os.clone(),
            endpoint: host.endpoint.to_string(),
            seen_at_ms: host.seen_at_ms,
            sessions: host.sessions.clone(),
            projects: host.projects.clone(),
            agents: host.agents.clone(),
        }
    }
}

async fn follow(inner: Weak<Inner>, id: String, link: Arc<Link>) {
    let mut states = link.state();
    let mut sessions = link.subscribe(Topic::Sessions);
    let mut projects = link.subscribe(Topic::Projects);
    let mut daemon = link.subscribe(Topic::Daemon);
    let mut state = *states.borrow_and_update();
    loop {
        let Some(owner) = inner.upgrade() else {
            return;
        };
        owner.on_state(&id, &link, state);
        drop(owner);
        tokio::select! {
            changed = states.changed() => {
                if changed.is_err() {
                    return;
                }
                state = *states.borrow_and_update();
            }
            Some(item) = sessions.recv() => {
                if let (Some(owner), Some(sessions)) = (inner.upgrade(), parsed::<Vec<Session>>(item)) {
                    owner.change(&id, |known| known.sessions = sessions);
                }
            }
            Some(item) = projects.recv() => {
                if let (Some(owner), Some(projects)) = (inner.upgrade(), parsed::<Vec<Project>>(item)) {
                    owner.change(&id, |known| known.projects = projects);
                }
            }
            Some(item) = daemon.recv() => {
                if let (Some(owner), Some(status)) = (inner.upgrade(), parsed::<Status>(item)) {
                    owner.change(&id, |known| known.limits = status.limits);
                }
            }
        }
    }
}

impl Inner {
    fn on_state(self: &Arc<Self>, id: &str, link: &Arc<Link>, state: LinkState) {
        let was = self.known(id).map(|known| known.state);
        if was == Some(state) {
            return;
        }
        self.change(id, |known| {
            known.state = state;
            if state == LinkState::Connected {
                known.seen_at_ms = now_ms();
            }
        });
        if state != LinkState::Connected {
            return;
        }
        let owner = Arc::clone(self);
        let id = id.to_owned();
        let link = Arc::clone(link);
        tokio::spawn(async move {
            let params = AgentsListParams { project: None };
            if let Ok(agents) = link.request::<AgentsList>(&params).await {
                owner.change(&id, |known| known.agents = agents);
            }
            owner.discover(id, link).await;
        });
    }
}

async fn discover_now_and_then(owner: Arc<Inner>) {
    let mut ticks = tokio::time::interval(DISCOVER_INTERVAL);
    loop {
        ticks.tick().await;
        let links: Vec<(String, Arc<Link>)> = lock(&owner.joined)
            .iter()
            .filter(|joined| joined.link.is_connected())
            .map(|joined| (joined.host.id.clone(), Arc::clone(&joined.link)))
            .collect();
        for (id, link) in links {
            owner.discover(id, link).await;
        }
    }
}

async fn save_when_asked(owner: Arc<Inner>) {
    loop {
        owner.saving.notified().await;
        tokio::time::sleep(SAVE_DELAY).await;
        owner.save().await;
    }
}

fn parsed<T: DeserializeOwned>(item: FeedItem) -> Option<T> {
    item.ok()
        .and_then(|value| serde_json::from_value(value).ok())
}

fn tailnet_address(host: &Host) -> Option<IpAddr> {
    host.endpoints.iter().find_map(|endpoint| match endpoint {
        mino_proto::Endpoint::Tailnet { address } => Some(*address),
        mino_proto::Endpoint::Unknown => None,
    })
}

fn now_ms() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_or(0, |since| {
            u64::try_from(since.as_millis()).unwrap_or(u64::MAX)
        })
}

fn lock<T>(mutex: &Mutex<T>) -> MutexGuard<'_, T> {
    mutex.lock().unwrap_or_else(PoisonError::into_inner)
}
