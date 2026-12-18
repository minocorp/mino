use std::collections::HashMap;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Arc, Mutex, MutexGuard, PoisonError};
use std::time::Duration;

use serde_json::Value;
use tokio::io::{AsyncBufRead, BufReader};
use tokio::sync::{mpsc, oneshot};
use tokio::task::JoinSet;

use mino_proto::{
    Initialize, InitializeParams, MAX_LINE_BYTES, Method, Notification, Peer, Ping, REVISION,
    Request, Response, RpcError,
};

use crate::endpoint::{Endpoint, Stream};
use crate::error::Error;
use crate::frame::{Frame, read_frame, write_lines};
use crate::paths::Paths;

const PING_INTERVAL: Duration = Duration::from_secs(15);
const OUTGOING_CAPACITY: usize = 64;

pub type Notifications = mpsc::UnboundedReceiver<Notification>;

#[derive(Debug)]
pub struct Connection {
    shared: Arc<Shared>,
    daemon: Peer,
    _tasks: JoinSet<()>,
}

impl Connection {
    pub async fn open(
        endpoint: Endpoint,
        paths: &Paths,
        client: Peer,
    ) -> Result<(Self, Notifications), Error> {
        let stream = endpoint.connect(paths).await?;
        let (mut connection, notifications) = Self::start(stream);
        let params = InitializeParams {
            client,
            revision: REVISION,
        };
        connection.daemon = connection.request::<Initialize>(&params).await?.daemon;
        Ok((connection, notifications))
    }

    pub fn daemon(&self) -> &Peer {
        &self.daemon
    }

    pub async fn request<M: Method>(&self, params: &M::Params) -> Result<M::Output, Error> {
        let value = self.shared.call::<M>(params).await?;
        serde_json::from_value(value).map_err(Error::InvalidOutput)
    }

    fn start(stream: Stream) -> (Self, Notifications) {
        let (reader, writer) = tokio::io::split(stream);
        let (out, outgoing) = mpsc::channel(OUTGOING_CAPACITY);
        let (notify, notifications) = mpsc::unbounded_channel();
        let shared = Arc::new(Shared {
            out,
            next_id: AtomicU64::new(1),
            state: Mutex::new(State::Open(HashMap::new())),
        });
        let mut tasks = JoinSet::new();
        tasks.spawn(async move {
            let _ = write_lines(writer, outgoing).await;
        });
        tasks.spawn(read_messages(
            BufReader::new(reader),
            Arc::clone(&shared),
            notify,
        ));
        tasks.spawn(keep_alive(Arc::clone(&shared)));
        let connection = Self {
            shared,
            daemon: Peer {
                name: String::new(),
                version: String::new(),
            },
            _tasks: tasks,
        };
        (connection, notifications)
    }
}

type Reply = oneshot::Sender<Result<Value, Error>>;

#[derive(Debug)]
struct Shared {
    out: mpsc::Sender<String>,
    next_id: AtomicU64,
    state: Mutex<State>,
}

#[derive(Debug)]
enum State {
    Open(HashMap<u64, Reply>),
    Closed(Option<RpcError>),
}

#[derive(Debug)]
enum Message {
    Response(Response),
    Notification(Notification),
}

impl Shared {
    async fn call<M: Method>(&self, params: &M::Params) -> Result<Value, Error> {
        let id = self.next_id.fetch_add(1, Ordering::Relaxed);
        let (reply, response) = oneshot::channel();
        self.wait_for(id, reply)?;
        let request = Request::new::<M>(id, params);
        let line = serde_json::to_string(&request).expect("requests always serialize");
        if self.out.send(line).await.is_err() {
            return Err(Error::Closed);
        }
        response.await.unwrap_or(Err(Error::Closed))
    }

    fn wait_for(&self, id: u64, reply: Reply) -> Result<(), Error> {
        match &mut *self.state() {
            State::Open(waiting) => {
                waiting.insert(id, reply);
                Ok(())
            }
            State::Closed(reason) => Err(closed(reason.as_ref())),
        }
    }

    fn resolve(&self, id: u64, result: Result<Value, RpcError>) {
        let State::Open(waiting) = &mut *self.state() else {
            return;
        };
        if let Some(reply) = waiting.remove(&id) {
            let _ = reply.send(result.map_err(Error::Rpc));
        }
    }

    fn close(&self, reason: Option<RpcError>) {
        let mut state = self.state();
        if let State::Open(waiting) = &mut *state {
            for (_, reply) in waiting.drain() {
                let _ = reply.send(Err(closed(reason.as_ref())));
            }
        }
        *state = State::Closed(reason);
    }

    fn state(&self) -> MutexGuard<'_, State> {
        self.state.lock().unwrap_or_else(PoisonError::into_inner)
    }
}

async fn read_messages<R>(
    mut reader: R,
    shared: Arc<Shared>,
    notify: mpsc::UnboundedSender<Notification>,
) where
    R: AsyncBufRead + Unpin,
{
    let mut reason = None;
    while let Ok(Frame::Line(line)) = read_frame(&mut reader, MAX_LINE_BYTES).await {
        match parse(&line) {
            Some(Message::Notification(notification)) => {
                let _ = notify.send(notification);
            }
            Some(Message::Response(response)) => match response.id {
                Some(id) => shared.resolve(id, response.into_result()),
                None => reason = response.error,
            },
            None => {}
        }
    }
    shared.close(reason);
}

async fn keep_alive(shared: Arc<Shared>) {
    loop {
        tokio::time::sleep(PING_INTERVAL).await;
        if shared.call::<Ping>(&()).await.is_err() {
            return;
        }
    }
}

fn parse(line: &[u8]) -> Option<Message> {
    let value: Value = serde_json::from_slice(line).ok()?;
    if value.get("method").is_some() {
        return serde_json::from_value(value)
            .ok()
            .map(Message::Notification);
    }
    serde_json::from_value(value).ok().map(Message::Response)
}

fn closed(reason: Option<&RpcError>) -> Error {
    reason.cloned().map_or(Error::Closed, Error::Rpc)
}

#[cfg(test)]
mod tests {
    use mino_proto::{DaemonStatus, EVENT};
    use tokio::io::{AsyncBufReadExt, AsyncWriteExt, DuplexStream, Lines};

    use super::*;

    struct FakeDaemon {
        lines: Lines<BufReader<tokio::io::ReadHalf<DuplexStream>>>,
        writer: tokio::io::WriteHalf<DuplexStream>,
    }

    impl FakeDaemon {
        async fn request(&mut self) -> Value {
            let line = self.lines.next_line().await.unwrap().unwrap();
            serde_json::from_str(&line).unwrap()
        }

        async fn send(&mut self, line: &str) {
            self.writer
                .write_all(format!("{line}\n").as_bytes())
                .await
                .unwrap();
        }
    }

    fn connect() -> (Connection, Notifications, FakeDaemon) {
        let (client, daemon) = tokio::io::duplex(4096);
        let (connection, notifications) = Connection::start(Box::new(client));
        let (reader, writer) = tokio::io::split(daemon);
        let daemon = FakeDaemon {
            lines: BufReader::new(reader).lines(),
            writer,
        };
        (connection, notifications, daemon)
    }

    #[tokio::test]
    async fn responses_are_matched_by_id_in_any_order() {
        let (connection, _notifications, mut daemon) = connect();
        let first = connection.request::<Ping>(&());
        let second = connection.request::<Ping>(&());
        let answer = async {
            let first_id = daemon.request().await["id"].as_u64().unwrap();
            let second_id = daemon.request().await["id"].as_u64().unwrap();
            daemon
                .send(&format!(
                    r#"{{"jsonrpc":"2.0","id":{second_id},"result":"second"}}"#
                ))
                .await;
            daemon
                .send(&format!(
                    r#"{{"jsonrpc":"2.0","id":{first_id},"result":"first"}}"#
                ))
                .await;
        };
        let (first, second, ()) = tokio::join!(first, second, answer);
        assert_eq!(first.unwrap(), "first");
        assert_eq!(second.unwrap(), "second");
    }

    #[tokio::test]
    async fn error_without_id_fails_pending_requests_when_the_daemon_closes() {
        let (connection, _notifications, mut daemon) = connect();
        let pending = connection.request::<DaemonStatus>(&());
        let reject = async {
            daemon.request().await;
            daemon
                .send(r#"{"jsonrpc":"2.0","id":null,"error":{"code":-32001,"message":"not an owner"}}"#)
                .await;
            drop(daemon);
        };
        let (result, ()) = tokio::join!(pending, reject);
        let Err(Error::Rpc(err)) = result else {
            panic!("expected an rpc error, got {result:?}");
        };
        assert_eq!(err.code, RpcError::NOT_OWNER);
    }

    #[tokio::test]
    async fn notifications_are_delivered_in_order() {
        let (_connection, mut notifications, mut daemon) = connect();
        daemon
            .send(r#"{"jsonrpc":"2.0","method":"event","params":{"subscription":1,"value":1}}"#)
            .await;
        daemon
            .send(r#"{"jsonrpc":"2.0","method":"event","params":{"subscription":1,"value":2}}"#)
            .await;
        for expected in [1, 2] {
            let notification = notifications.recv().await.unwrap();
            assert_eq!(notification.method, EVENT);
            assert_eq!(notification.params["value"], expected);
        }
    }

    #[tokio::test]
    async fn requests_after_close_fail() {
        let (connection, _notifications, daemon) = connect();
        drop(daemon);
        tokio::task::yield_now().await;
        let result = connection.request::<Ping>(&()).await;
        assert!(matches!(result, Err(Error::Closed)));
    }
}
