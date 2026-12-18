use std::collections::HashMap;
use std::sync::{Arc, Mutex, MutexGuard, PoisonError};
use std::time::{Duration, SystemTime, UNIX_EPOCH};

use serde_json::Value;
use tokio::sync::{Notify, mpsc, watch};
use tokio::task::JoinHandle;
use tokio::time::{Instant, sleep_until, timeout};

use mino_proto::{
    EVENT, Event, Method, Notification, Peer, Ping, RpcError, Subscribe, SubscribeParams, Topic,
    Unsubscribe, UnsubscribeParams,
};

use crate::connection::{Connection, Notifications};
use crate::endpoint::Endpoint;
use crate::error::Error;
use crate::paths::Paths;

const REQUEST_TIMEOUT: Duration = Duration::from_secs(30);
const PING_TIMEOUT: Duration = Duration::from_secs(10);
const PING_INTERVAL: Duration = Duration::from_secs(15);
const RETRY_MIN: Duration = Duration::from_millis(500);
const RETRY_MAX: Duration = Duration::from_secs(10);

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum LinkState {
    Connecting,
    Connected,
    Offline,
    NotOwner,
    Outdated,
}

pub type FeedItem = Result<Value, RpcError>;

#[derive(Debug)]
pub struct Link {
    shared: Arc<Shared>,
    task: JoinHandle<()>,
}

#[derive(Debug)]
pub struct Subscription {
    id: u64,
    items: mpsc::UnboundedReceiver<FeedItem>,
    shared: Arc<Shared>,
}

impl Link {
    pub fn start(endpoint: Endpoint, paths: Paths, client: Peer) -> Self {
        let (commands, received) = mpsc::unbounded_channel();
        let shared = Arc::new(Shared {
            endpoint: Mutex::new(endpoint),
            connection: Mutex::new(None),
            state: watch::Sender::new(LinkState::Connecting),
            feeds: Mutex::new(Feeds::default()),
            commands,
            wake: Notify::new(),
        });
        let supervisor = Supervisor {
            shared: Arc::clone(&shared),
            paths,
            client,
            commands: received,
        };
        let task = tokio::spawn(supervisor.run());
        Self { shared, task }
    }

    pub fn endpoint(&self) -> Endpoint {
        *lock(&self.shared.endpoint)
    }

    pub fn state(&self) -> watch::Receiver<LinkState> {
        self.shared.state.subscribe()
    }

    pub fn is_connected(&self) -> bool {
        *self.shared.state.borrow() == LinkState::Connected
    }

    pub async fn request<M: Method>(&self, params: &M::Params) -> Result<M::Output, Error> {
        let connection = lock(&self.shared.connection).clone().ok_or(Error::Closed)?;
        timeout(REQUEST_TIMEOUT, connection.request::<M>(params))
            .await
            .map_err(|_| Error::TimedOut)?
    }

    pub fn subscribe(&self, topic: Topic) -> Subscription {
        let (sender, items) = mpsc::unbounded_channel();
        let id = {
            let mut feeds = lock(&self.shared.feeds);
            feeds.next += 1;
            let id = feeds.next;
            feeds.local.insert(
                id,
                Feed {
                    topic,
                    sender,
                    remote: None,
                },
            );
            id
        };
        let _ = self.shared.commands.send(Command::Attach(id));
        Subscription {
            id,
            items,
            shared: Arc::clone(&self.shared),
        }
    }

    pub fn move_to(&self, endpoint: Endpoint) {
        let previous = std::mem::replace(&mut *lock(&self.shared.endpoint), endpoint);
        if previous != endpoint {
            let _ = self.shared.commands.send(Command::Reconnect);
        }
    }

    pub fn nudge(&self) {
        self.shared.wake.notify_one();
    }
}

impl Drop for Link {
    fn drop(&mut self) {
        self.task.abort();
    }
}

impl Subscription {
    pub async fn recv(&mut self) -> Option<FeedItem> {
        self.items.recv().await
    }
}

impl Drop for Subscription {
    fn drop(&mut self) {
        let remote = {
            let mut feeds = lock(&self.shared.feeds);
            let remote = feeds.local.remove(&self.id).and_then(|feed| feed.remote);
            if let Some(remote) = remote {
                feeds.remote.remove(&remote);
            }
            remote
        };
        if let Some(remote) = remote {
            let _ = self.shared.commands.send(Command::Detach(remote));
        }
    }
}

#[derive(Debug)]
struct Shared {
    endpoint: Mutex<Endpoint>,
    connection: Mutex<Option<Arc<Connection>>>,
    state: watch::Sender<LinkState>,
    feeds: Mutex<Feeds>,
    commands: mpsc::UnboundedSender<Command>,
    wake: Notify,
}

#[derive(Debug, Default)]
struct Feeds {
    next: u64,
    local: HashMap<u64, Feed>,
    remote: HashMap<u64, u64>,
}

#[derive(Debug)]
struct Feed {
    topic: Topic,
    sender: mpsc::UnboundedSender<FeedItem>,
    remote: Option<u64>,
}

#[derive(Debug)]
enum Command {
    Attach(u64),
    Detach(u64),
    Reconnect,
}

#[derive(Debug)]
enum Lost {
    Dropped,
    Stopped,
}

#[derive(Debug)]
struct Supervisor {
    shared: Arc<Shared>,
    paths: Paths,
    client: Peer,
    commands: mpsc::UnboundedReceiver<Command>,
}

impl Supervisor {
    async fn run(mut self) {
        let mut failures = 0;
        loop {
            let endpoint = *lock(&self.shared.endpoint);
            match Connection::open(endpoint, &self.paths, self.client.clone()).await {
                Ok((connection, notifications)) => {
                    failures = 0;
                    if let Lost::Stopped = self.serve(connection, notifications).await {
                        return;
                    }
                    self.shared.state.send_replace(LinkState::Connecting);
                }
                Err(err) => {
                    failures += 1;
                    self.shared.state.send_replace(state_after(&err));
                    if self.wait(retry_delay(failures)).await {
                        self.shared.state.send_replace(LinkState::Connecting);
                    }
                }
            }
        }
    }

    async fn wait(&mut self, delay: Duration) -> bool {
        let deadline = Instant::now() + delay;
        loop {
            tokio::select! {
                () = sleep_until(deadline) => return false,
                () = self.shared.wake.notified() => return true,
                command = self.commands.recv() => match command {
                    Some(Command::Reconnect) => return true,
                    Some(Command::Attach(_) | Command::Detach(_)) => {}
                    None => return false,
                },
            }
        }
    }

    async fn serve(&mut self, connection: Connection, mut notifications: Notifications) -> Lost {
        let connection = Arc::new(connection);
        *lock(&self.shared.connection) = Some(Arc::clone(&connection));
        let lost = self.follow(&connection, &mut notifications).await;
        *lock(&self.shared.connection) = None;
        let mut feeds = lock(&self.shared.feeds);
        feeds.remote.clear();
        for feed in feeds.local.values_mut() {
            feed.remote = None;
        }
        lost
    }

    async fn follow(
        &mut self,
        connection: &Arc<Connection>,
        notifications: &mut Notifications,
    ) -> Lost {
        let waiting: Vec<u64> = lock(&self.shared.feeds).local.keys().copied().collect();
        for id in waiting {
            if self.attach(connection, id).await.is_err() {
                return Lost::Dropped;
            }
        }
        self.shared.state.send_replace(LinkState::Connected);
        let mut ping = tokio::time::interval_at(Instant::now() + PING_INTERVAL, PING_INTERVAL);
        loop {
            let is_alive = tokio::select! {
                notification = notifications.recv() => match notification {
                    Some(notification) => {
                        self.route(notification);
                        true
                    }
                    None => false,
                },
                command = self.commands.recv() => match command {
                    Some(Command::Attach(id)) => self.attach(connection, id).await.is_ok(),
                    Some(Command::Detach(remote)) => {
                        detach(connection, remote);
                        true
                    }
                    Some(Command::Reconnect) => false,
                    None => return Lost::Stopped,
                },
                _ = ping.tick() => is_alive(connection).await,
                () = self.shared.wake.notified() => is_alive(connection).await,
            };
            if !is_alive {
                return Lost::Dropped;
            }
        }
    }

    async fn attach(&self, connection: &Arc<Connection>, id: u64) -> Result<(), Error> {
        let topic = match lock(&self.shared.feeds).local.get(&id) {
            Some(feed) if feed.remote.is_none() => feed.topic.clone(),
            _ => return Ok(()),
        };
        let params = SubscribeParams { topic };
        let subscribing = connection.request::<Subscribe>(&params);
        let item = match timeout(PING_TIMEOUT, subscribing).await {
            Err(_) => return Err(Error::TimedOut),
            Ok(Err(Error::Rpc(err))) => Err(err),
            Ok(Err(err)) => return Err(err),
            Ok(Ok(subscribed)) => Ok(subscribed),
        };
        let mut feeds = lock(&self.shared.feeds);
        let Some(feed) = feeds.local.get_mut(&id) else {
            if let Ok(subscribed) = item {
                detach(connection, subscribed.subscription);
            }
            return Ok(());
        };
        match item {
            Ok(subscribed) => {
                feed.remote = Some(subscribed.subscription);
                let _ = feed.sender.send(Ok(subscribed.value));
                feeds.remote.insert(subscribed.subscription, id);
            }
            Err(err) => {
                let _ = feed.sender.send(Err(err));
            }
        }
        Ok(())
    }

    fn route(&self, notification: Notification) {
        if notification.method != EVENT {
            return;
        }
        let Ok(event) = serde_json::from_value::<Event>(notification.params) else {
            return;
        };
        let feeds = lock(&self.shared.feeds);
        let feed = feeds
            .remote
            .get(&event.subscription)
            .and_then(|id| feeds.local.get(id));
        if let Some(feed) = feed {
            let _ = feed.sender.send(Ok(event.value));
        }
    }
}

fn detach(connection: &Arc<Connection>, remote: u64) {
    let connection = Arc::clone(connection);
    tokio::spawn(async move {
        let params = UnsubscribeParams {
            subscription: remote,
        };
        let _ = timeout(PING_TIMEOUT, connection.request::<Unsubscribe>(&params)).await;
    });
}

async fn is_alive(connection: &Connection) -> bool {
    matches!(
        timeout(PING_TIMEOUT, connection.request::<Ping>(&())).await,
        Ok(Ok(_))
    )
}

fn state_after(err: &Error) -> LinkState {
    match err {
        Error::Rpc(err) if err.code == RpcError::NOT_OWNER => LinkState::NotOwner,
        Error::Rpc(err) if err.code == RpcError::UNSUPPORTED_REVISION => LinkState::Outdated,
        _ => LinkState::Offline,
    }
}

fn retry_delay(failures: u32) -> Duration {
    let doubled = RETRY_MIN.saturating_mul(1 << failures.saturating_sub(1).min(5));
    let delay = doubled.min(RETRY_MAX);
    let spread = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_or(0, |since| since.subsec_millis() % 250);
    delay + Duration::from_millis(u64::from(spread))
}

fn lock<T>(mutex: &Mutex<T>) -> MutexGuard<'_, T> {
    mutex.lock().unwrap_or_else(PoisonError::into_inner)
}
