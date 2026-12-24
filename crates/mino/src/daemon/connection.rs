use std::collections::HashMap;
use std::ops::ControlFlow;
use std::pin::Pin;
use std::sync::Arc;
use std::sync::atomic::Ordering;
use std::task::{Context, Poll};
use std::time::Duration;
use std::{fmt, io};

use futures_util::{SinkExt, StreamExt};
use serde::Serialize;
use serde_json::Value;
use tokio::io::{AsyncBufRead, AsyncRead, AsyncReadExt, AsyncWrite, BufReader, ReadBuf};
use tokio::sync::mpsc;
use tokio::task::JoinHandle;
use tokio_tungstenite::tungstenite::Message;
use tokio_tungstenite::tungstenite::handshake::server::{
    ErrorResponse, Request as HttpRequest, Response as HttpResponse,
};
use tokio_tungstenite::tungstenite::http::StatusCode;

use mino_client::{Frame, VERSION, read_frame, write_lines};
use mino_proto::{
    DaemonStop, Event, Initialize, InitializeResult, MIN_REVISION, Method, Notification, Peer,
    REVISION, Request, Response, RevisionRange, RpcError, Subscribe, SubscribeResult,
    TerminalsResize, TerminalsWrite, Unsubscribe,
};

use crate::daemon::feed::Feed;
use crate::daemon::methods::{self, output, params_of};
use mino_client::DAEMON_NAME;

use crate::daemon::Daemon;

const OUTGOING_CAPACITY: usize = 64;
const FLUSH_TIMEOUT: Duration = Duration::from_secs(5);
const HTTP_GET_PREFIX: &[u8; 4] = b"GET ";

pub async fn serve_auto<S>(mut stream: S, principal: Principal, daemon: Arc<Daemon>)
where
    S: AsyncRead + AsyncWrite + Unpin + Send + 'static,
{
    let mut prefix = [0_u8; 4];
    let mut len = 0;
    while len < prefix.len() {
        let reading = stream.read(&mut prefix[len..]);
        match tokio::time::timeout(daemon.options.idle_timeout, reading).await {
            Ok(Ok(0)) => break,
            Ok(Ok(read)) => {
                len += read;
                if prefix[0] != HTTP_GET_PREFIX[0] {
                    break;
                }
            }
            Ok(Err(_)) | Err(_) => return,
        }
    }
    let prefixed = Prefixed::new(prefix, len, stream);
    if len == HTTP_GET_PREFIX.len() && &prefix == HTTP_GET_PREFIX {
        serve_websocket(prefixed, principal, daemon).await;
    } else {
        serve(prefixed, principal, daemon).await;
    }
}

pub async fn serve_websocket<S>(stream: S, principal: Principal, daemon: Arc<Daemon>)
where
    S: AsyncRead + AsyncWrite + Unpin + Send + 'static,
{
    let id = daemon.next_connection.fetch_add(1, Ordering::Relaxed);
    let socket = match tokio_tungstenite::accept_hdr_async(stream, reject_origin_header).await {
        Ok(socket) => socket,
        Err(err) => {
            daemon.log.line(format_args!(
                "websocket {id} rejected for {principal}: {err}"
            ));
            return;
        }
    };
    daemon
        .log
        .line(format_args!("websocket {id} opened by {principal}"));
    let (mut sink, mut incoming) = socket.split();
    let (out, mut outgoing) = mpsc::channel::<String>(OUTGOING_CAPACITY);
    let mut writer = tokio::spawn(async move {
        while let Some(line) = outgoing.recv().await {
            if sink.send(Message::Text(line.into())).await.is_err() {
                break;
            }
        }
        let _ = sink.close().await;
    });

    let mut connection = Connection::new(id, Arc::clone(&daemon), out);
    let end = connection.run_websocket(&mut incoming).await;
    drop(connection);
    if tokio::time::timeout(FLUSH_TIMEOUT, &mut writer)
        .await
        .is_err()
    {
        writer.abort();
    }

    daemon
        .log
        .line(format_args!("websocket {id} closed: {end}"));
    if let End::Stop = end {
        daemon.shutdown.notify_one();
    }
}

fn reject_origin_header(
    request: &HttpRequest,
    response: HttpResponse,
) -> Result<HttpResponse, ErrorResponse> {
    if request.headers().contains_key("origin") {
        let mut rejected = ErrorResponse::new(Some("browser origins are not allowed".into()));
        *rejected.status_mut() = StatusCode::FORBIDDEN;
        return Err(rejected);
    }
    Ok(response)
}

#[derive(Debug)]
struct Prefixed<S> {
    head: [u8; 4],
    pos: usize,
    len: usize,
    inner: S,
}

impl<S> Prefixed<S> {
    fn new(head: [u8; 4], len: usize, inner: S) -> Self {
        Self {
            head,
            pos: 0,
            len,
            inner,
        }
    }
}

impl<S: AsyncRead + Unpin> AsyncRead for Prefixed<S> {
    fn poll_read(
        mut self: Pin<&mut Self>,
        cx: &mut Context<'_>,
        buf: &mut ReadBuf<'_>,
    ) -> Poll<io::Result<()>> {
        if self.pos < self.len {
            let remaining = self.len - self.pos;
            let take = remaining.min(buf.remaining());
            buf.put_slice(&self.head[self.pos..self.pos + take]);
            self.pos += take;
            return Poll::Ready(Ok(()));
        }
        Pin::new(&mut self.inner).poll_read(cx, buf)
    }
}

impl<S: AsyncWrite + Unpin> AsyncWrite for Prefixed<S> {
    fn poll_write(
        mut self: Pin<&mut Self>,
        cx: &mut Context<'_>,
        buf: &[u8],
    ) -> Poll<io::Result<usize>> {
        Pin::new(&mut self.inner).poll_write(cx, buf)
    }

    fn poll_flush(mut self: Pin<&mut Self>, cx: &mut Context<'_>) -> Poll<io::Result<()>> {
        Pin::new(&mut self.inner).poll_flush(cx)
    }

    fn poll_shutdown(mut self: Pin<&mut Self>, cx: &mut Context<'_>) -> Poll<io::Result<()>> {
        Pin::new(&mut self.inner).poll_shutdown(cx)
    }
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Principal {
    Local,
    Tailnet { login: String, node: String },
}

impl fmt::Display for Principal {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Self::Local => f.write_str("a local client"),
            Self::Tailnet { login, node } => write!(f, "{login} on {node}"),
        }
    }
}

pub async fn serve<S>(stream: S, principal: Principal, daemon: Arc<Daemon>)
where
    S: AsyncRead + AsyncWrite + Send + 'static,
{
    let id = daemon.next_connection.fetch_add(1, Ordering::Relaxed);
    daemon
        .log
        .line(format_args!("connection {id} opened by {principal}"));
    let (reader, writer) = tokio::io::split(stream);
    let (out, outgoing) = mpsc::channel(OUTGOING_CAPACITY);
    let mut writer = tokio::spawn(write_lines(writer, outgoing));

    let mut connection = Connection::new(id, Arc::clone(&daemon), out);
    let end = connection.run(BufReader::new(reader)).await;
    drop(connection);
    if tokio::time::timeout(FLUSH_TIMEOUT, &mut writer)
        .await
        .is_err()
    {
        writer.abort();
    }

    daemon
        .log
        .line(format_args!("connection {id} closed: {end}"));
    if let End::Stop = end {
        daemon.shutdown.notify_one();
    }
}

#[derive(Debug)]
struct Connection {
    id: u64,
    daemon: Arc<Daemon>,
    out: mpsc::Sender<String>,
    client: Option<ClientCount>,
    subscriptions: HashMap<u64, JoinHandle<()>>,
    next_subscription: u64,
}

#[derive(Debug)]
enum End {
    Closed,
    Idle,
    TooLong,
    Failed(io::Error),
    Refused,
    Stop,
}

impl fmt::Display for End {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Self::Closed => f.write_str("closed by peer"),
            Self::Idle => f.write_str("idle for too long"),
            Self::TooLong => f.write_str("line too long"),
            Self::Failed(err) => write!(f, "read failed: {err}"),
            Self::Refused => f.write_str("did not initialize"),
            Self::Stop => f.write_str("daemon stop requested"),
        }
    }
}

impl Connection {
    fn new(id: u64, daemon: Arc<Daemon>, out: mpsc::Sender<String>) -> Self {
        Self {
            id,
            daemon,
            out,
            client: None,
            subscriptions: HashMap::new(),
            next_subscription: 1,
        }
    }

    async fn run_websocket<S>(&mut self, incoming: &mut S) -> End
    where
        S: futures_util::Stream<Item = Result<Message, tokio_tungstenite::tungstenite::Error>>
            + Unpin,
    {
        let options = self.daemon.options;
        loop {
            let next = tokio::time::timeout(options.idle_timeout, incoming.next()).await;
            let frame = match next {
                Err(_) => return End::Idle,
                Ok(None) => return End::Closed,
                Ok(Some(Err(err))) => return End::Failed(io::Error::other(err.to_string())),
                Ok(Some(Ok(frame))) => frame,
            };
            let bytes = match frame {
                Message::Text(text) => text.as_bytes().to_vec(),
                Message::Binary(data) => data.to_vec(),
                Message::Close(_) => return End::Closed,
                Message::Ping(_) | Message::Pong(_) | Message::Frame(_) => continue,
            };
            if bytes.len() > options.max_line_bytes {
                self.send(&invalid_request(None, "line too long")).await;
                return End::TooLong;
            }
            if let ControlFlow::Break(end) = self.handle(&bytes).await {
                return end;
            }
        }
    }

    async fn run<R: AsyncBufRead + Unpin>(&mut self, mut reader: R) -> End {
        let options = self.daemon.options;
        loop {
            let reading = read_frame(&mut reader, options.max_line_bytes);
            let line = match tokio::time::timeout(options.idle_timeout, reading).await {
                Err(_) => return End::Idle,
                Ok(Err(err)) => return End::Failed(err),
                Ok(Ok(Frame::End)) => return End::Closed,
                Ok(Ok(Frame::TooLong)) => {
                    self.send(&invalid_request(None, "line too long")).await;
                    return End::TooLong;
                }
                Ok(Ok(Frame::Line(line))) => line,
            };
            if let ControlFlow::Break(end) = self.handle(&line).await {
                return end;
            }
        }
    }

    async fn handle(&mut self, line: &[u8]) -> ControlFlow<End> {
        let request = match parse(line) {
            Ok(Some(request)) => request,
            Ok(None) if self.is_initialized() => return ControlFlow::Continue(()),
            Ok(None) => return self.refuse(None).await,
            Err(response) => {
                self.send(&response).await;
                return self.continue_if_initialized();
            }
        };
        if self.is_initialized() {
            self.dispatch(request).await
        } else {
            self.initialize(request).await
        }
    }

    async fn initialize(&mut self, request: Request) -> ControlFlow<End> {
        if request.method != Initialize::NAME {
            return self.refuse(Some(request.id)).await;
        }
        match accept_initialize(request.params) {
            Ok(result) => {
                self.client = Some(ClientCount::enter(Arc::clone(&self.daemon)));
                self.daemon.log.line(format_args!(
                    "connection {} initialized at revision {}",
                    self.id, result.revision
                ));
                self.send(&Response::ok(request.id, output::<Initialize>(&result)))
                    .await;
                ControlFlow::Continue(())
            }
            Err(err) => {
                self.send(&Response::err(Some(request.id), err)).await;
                ControlFlow::Break(End::Refused)
            }
        }
    }

    async fn dispatch(&mut self, request: Request) -> ControlFlow<End> {
        let Request {
            id, method, params, ..
        } = request;
        match method.as_str() {
            Initialize::NAME => {
                self.send(&invalid_request(Some(id), "already initialized"))
                    .await;
            }
            Subscribe::NAME => self.subscribe(id, params).await,
            Unsubscribe::NAME => self.unsubscribe(id, params).await,
            DaemonStop::NAME => {
                self.send(&Response::ok(id, output::<DaemonStop>(&())))
                    .await;
                return ControlFlow::Break(End::Stop);
            }
            TerminalsWrite::NAME | TerminalsResize::NAME => {
                self.call_in_order(id, &method, params).await;
            }
            _ => self.spawn_call(id, method, params),
        }
        ControlFlow::Continue(())
    }

    async fn subscribe(&mut self, id: u64, params: Value) {
        let mut feed = match self.open_feed(params).await {
            Ok(feed) => feed,
            Err(err) => return self.send(&Response::err(Some(id), err)).await,
        };
        let subscription = self.next_subscription;
        self.next_subscription += 1;
        let result = SubscribeResult {
            subscription,
            value: feed.next().await.unwrap_or_default(),
        };
        self.send(&Response::ok(id, output::<Subscribe>(&result)))
            .await;
        let forwarder = tokio::spawn(forward(subscription, feed, self.out.clone()));
        self.subscriptions.insert(subscription, forwarder);
    }

    async fn open_feed(&self, params: Value) -> Result<Feed, RpcError> {
        let params = params_of::<Subscribe>(params)?;
        Feed::open(&self.daemon, params.topic)
            .await
            .map_err(|err| RpcError::new(RpcError::INVALID_PARAMS, format!("{err:#}")))
    }

    async fn unsubscribe(&mut self, id: u64, params: Value) {
        let removed = params_of::<Unsubscribe>(params).and_then(|params| {
            self.subscriptions
                .remove(&params.subscription)
                .ok_or_else(|| RpcError::new(RpcError::INVALID_PARAMS, "unknown subscription"))
        });
        let response = match removed {
            Ok(forwarder) => {
                forwarder.abort();
                Response::ok(id, output::<Unsubscribe>(&()))
            }
            Err(err) => Response::err(Some(id), err),
        };
        self.send(&response).await;
    }

    fn spawn_call(&self, id: u64, method: String, params: Value) {
        let daemon = Arc::clone(&self.daemon);
        let out = self.out.clone();
        tokio::spawn(async move {
            let response = response_of(id, methods::call(&daemon, &method, params).await);
            let _ = out.send(to_line(&response)).await;
        });
    }

    async fn call_in_order(&self, id: u64, method: &str, params: Value) {
        let outcome = methods::call_in_order(&self.daemon, method, params);
        self.send(&response_of(id, outcome)).await;
    }

    async fn refuse(&self, id: Option<u64>) -> ControlFlow<End> {
        let err = RpcError::new(RpcError::NOT_INITIALIZED, "initialize must come first");
        self.send(&Response::err(id, err)).await;
        ControlFlow::Break(End::Refused)
    }

    fn continue_if_initialized(&self) -> ControlFlow<End> {
        if self.is_initialized() {
            ControlFlow::Continue(())
        } else {
            ControlFlow::Break(End::Refused)
        }
    }

    fn is_initialized(&self) -> bool {
        self.client.is_some()
    }

    async fn send(&self, message: &impl Serialize) {
        let _ = self.out.send(to_line(message)).await;
    }
}

impl Drop for Connection {
    fn drop(&mut self) {
        for forwarder in self.subscriptions.values() {
            forwarder.abort();
        }
    }
}

#[derive(Debug)]
struct ClientCount(Arc<Daemon>);

impl ClientCount {
    fn enter(daemon: Arc<Daemon>) -> Self {
        daemon.status.send_modify(|status| status.clients += 1);
        Self(daemon)
    }
}

impl Drop for ClientCount {
    fn drop(&mut self) {
        self.0.status.send_modify(|status| status.clients -= 1);
    }
}

async fn forward(subscription: u64, mut feed: Feed, out: mpsc::Sender<String>) {
    while let Some(value) = feed.next().await {
        let event = Event {
            subscription,
            value,
        };
        let line = to_line(&Notification::event(&event));
        if out.send(line).await.is_err() {
            return;
        }
    }
}

fn parse(line: &[u8]) -> Result<Option<Request>, Response> {
    let value: Value = serde_json::from_slice(line).map_err(|err| {
        Response::err(None, RpcError::new(RpcError::PARSE_ERROR, err.to_string()))
    })?;
    let Some(id) = value.get("id") else {
        return if value.is_object() {
            Ok(None)
        } else {
            Err(invalid_request(None, "message must be an object"))
        };
    };
    let Some(id) = id.as_u64() else {
        return Err(invalid_request(None, "id must be an unsigned integer"));
    };
    serde_json::from_value(value)
        .map(Some)
        .map_err(|err| invalid_request(Some(id), &err.to_string()))
}

fn accept_initialize(params: Value) -> Result<InitializeResult, RpcError> {
    let params = params_of::<Initialize>(params)?;
    let revision = params.revision.min(REVISION);
    if revision < MIN_REVISION {
        let range = RevisionRange {
            min: MIN_REVISION,
            max: REVISION,
        };
        let message = format!("revision {} is not supported", params.revision);
        return Err(RpcError::new(RpcError::UNSUPPORTED_REVISION, message).with_data(&range));
    }
    Ok(InitializeResult {
        revision,
        daemon: Peer {
            name: DAEMON_NAME.into(),
            version: VERSION.into(),
        },
    })
}

fn response_of(id: u64, outcome: Result<Value, RpcError>) -> Response {
    match outcome {
        Ok(value) => Response::ok(id, value),
        Err(err) => Response::err(Some(id), err),
    }
}

fn invalid_request(id: Option<u64>, message: &str) -> Response {
    Response::err(id, RpcError::new(RpcError::INVALID_REQUEST, message))
}

fn to_line(message: &impl Serialize) -> String {
    serde_json::to_string(message).expect("protocol messages always serialize")
}

#[cfg(test)]
mod tests {
    use serde_json::json;

    use super::*;
    use crate::daemon::Options;
    #[cfg(unix)]
    use crate::daemon::tests::scratch_dir;
    use crate::daemon::tests::{FakeTailscale, connect_local, test_daemon, test_options};

    fn error_code(message: &Value) -> Option<i64> {
        message["error"]["code"].as_i64()
    }

    #[tokio::test]
    async fn requests_before_initialize_close_the_connection() {
        let daemon = test_daemon(FakeTailscale::default(), test_options());
        let mut peer = connect_local(&daemon);
        let reply = peer.call(1, "ping", Value::Null).await;
        assert_eq!(error_code(&reply), Some(RpcError::NOT_INITIALIZED.into()));
        assert_eq!(reply["id"], 1);
        assert_eq!(peer.receive().await, None);
    }

    #[tokio::test]
    async fn initialize_settles_on_the_daemon_revision() {
        let daemon = test_daemon(FakeTailscale::default(), test_options());
        let mut peer = connect_local(&daemon);
        let params = json!({"client": {"name": "future", "version": "9"}, "revision": 9});
        let reply = peer.call(1, "initialize", params).await;
        assert_eq!(reply["result"]["revision"], REVISION);
        assert_eq!(reply["result"]["daemon"]["name"], DAEMON_NAME);
    }

    #[tokio::test]
    async fn unsupported_revision_reports_the_supported_range() {
        let daemon = test_daemon(FakeTailscale::default(), test_options());
        let mut peer = connect_local(&daemon);
        let params = json!({"client": {"name": "past", "version": "0"}, "revision": 0});
        let reply = peer.call(1, "initialize", params).await;
        assert_eq!(
            error_code(&reply),
            Some(RpcError::UNSUPPORTED_REVISION.into())
        );
        assert_eq!(
            reply["error"]["data"],
            json!({"min": MIN_REVISION, "max": REVISION})
        );
        assert_eq!(peer.receive().await, None);
    }

    #[cfg(unix)]
    #[tokio::test]
    async fn terminal_writes_arrive_in_the_order_sent() {
        use base64::Engine;
        use base64::engine::general_purpose::STANDARD;
        use mino_proto::TerminalSize;

        let daemon = test_daemon(FakeTailscale::default(), test_options());
        let size = TerminalSize { cols: 80, rows: 24 };
        let folder = scratch_dir();
        let terminal = daemon.terminals.open("s1", &folder, size).await.unwrap();
        let mut peer = connect_local(&daemon);
        peer.initialize().await;
        let topic = json!({"topic": {"terminal": terminal.id}});
        let subscribed = peer.call(2, "subscribe", topic).await;
        assert_eq!(subscribed["result"]["value"]["kind"], "snapshot");

        for (offset, character) in "echo in-order-$((6 * 7))\n".chars().enumerate() {
            let params = json!({"id": terminal.id, "data": character.to_string()});
            let request = json!({"jsonrpc": "2.0", "id": 10 + offset, "method": "terminals/write", "params": params});
            peer.send(&request.to_string()).await;
        }
        let mut seen = Vec::new();
        while !String::from_utf8_lossy(&seen).contains("in-order-42") {
            let message = peer.receive().await.unwrap();
            let value = &message["params"]["value"];
            if value["kind"] == "output" {
                seen.extend(STANDARD.decode(value["data"].as_str().unwrap()).unwrap());
            }
        }
        daemon.terminals.close_all();
    }

    #[tokio::test]
    async fn string_ids_are_invalid_requests() {
        let daemon = test_daemon(FakeTailscale::default(), test_options());
        let mut peer = connect_local(&daemon);
        peer.initialize().await;
        peer.send(r#"{"jsonrpc":"2.0","id":"a","method":"ping"}"#)
            .await;
        let reply = peer.receive().await.unwrap();
        assert_eq!(error_code(&reply), Some(RpcError::INVALID_REQUEST.into()));
        assert_eq!(reply["id"], Value::Null);
        assert_eq!(peer.call(2, "ping", Value::Null).await["result"], "pong");
    }

    #[tokio::test]
    async fn unknown_notifications_are_ignored() {
        let daemon = test_daemon(FakeTailscale::default(), test_options());
        let mut peer = connect_local(&daemon);
        peer.initialize().await;
        peer.send(r#"{"jsonrpc":"2.0","method":"cancel","params":{"id":9}}"#)
            .await;
        assert_eq!(peer.call(2, "ping", Value::Null).await["result"], "pong");
    }

    #[tokio::test]
    async fn unknown_methods_keep_the_request_id() {
        let daemon = test_daemon(FakeTailscale::default(), test_options());
        let mut peer = connect_local(&daemon);
        peer.initialize().await;
        let reply = peer.call(5, "weather/today", Value::Null).await;
        assert_eq!(reply["id"], 5);
        assert_eq!(error_code(&reply), Some(RpcError::METHOD_NOT_FOUND.into()));
    }

    #[tokio::test]
    async fn slow_requests_do_not_hold_back_later_ones() {
        let tailscale = FakeTailscale {
            delay: Duration::from_millis(300),
            ..FakeTailscale::default()
        };
        let daemon = test_daemon(tailscale, test_options());
        let mut peer = connect_local(&daemon);
        peer.initialize().await;
        peer.send(r#"{"jsonrpc":"2.0","id":2,"method":"hosts/list"}"#)
            .await;
        peer.send(r#"{"jsonrpc":"2.0","id":3,"method":"ping"}"#)
            .await;
        assert_eq!(peer.receive().await.unwrap()["id"], 3);
        assert_eq!(peer.receive().await.unwrap()["id"], 2);
    }

    #[tokio::test]
    async fn status_counts_only_initialized_clients() {
        let daemon = test_daemon(FakeTailscale::default(), test_options());
        let _silent = connect_local(&daemon);
        let mut peer = connect_local(&daemon);
        peer.initialize().await;
        let reply = peer.call(2, "daemon/status", Value::Null).await;
        assert_eq!(reply["result"]["clients"], 1);
        assert_eq!(reply["result"]["tailscale"]["state"], "off");
    }

    #[tokio::test]
    async fn subscribers_see_clients_come_and_go() {
        let daemon = test_daemon(FakeTailscale::default(), test_options());
        let mut watcher = connect_local(&daemon);
        watcher.initialize().await;
        let reply = watcher
            .call(2, "subscribe", json!({"topic": "daemon"}))
            .await;
        let subscription = reply["result"]["subscription"].clone();
        assert_eq!(reply["result"]["value"]["clients"], 1);

        let mut other = connect_local(&daemon);
        other.initialize().await;
        let joined = watcher.receive().await.unwrap();
        assert_eq!(joined["method"], "event");
        assert_eq!(joined["params"]["subscription"], subscription);
        assert_eq!(joined["params"]["value"]["clients"], 2);

        drop(other);
        let left = watcher.receive().await.unwrap();
        assert_eq!(left["params"]["value"]["clients"], 1);
    }

    #[tokio::test]
    async fn unsubscribing_an_unknown_subscription_is_invalid() {
        let daemon = test_daemon(FakeTailscale::default(), test_options());
        let mut peer = connect_local(&daemon);
        peer.initialize().await;
        let reply = peer
            .call(2, "unsubscribe", json!({"subscription": 42}))
            .await;
        assert_eq!(error_code(&reply), Some(RpcError::INVALID_PARAMS.into()));
    }

    #[tokio::test]
    async fn idle_connections_are_closed() {
        let options = Options {
            idle_timeout: Duration::from_millis(50),
            ..test_options()
        };
        let daemon = test_daemon(FakeTailscale::default(), options);
        let mut peer = connect_local(&daemon);
        peer.initialize().await;
        assert_eq!(peer.receive().await, None);
    }

    #[tokio::test]
    async fn lines_over_the_limit_close_the_connection() {
        let daemon = test_daemon(FakeTailscale::default(), test_options());
        let mut peer = connect_local(&daemon);
        peer.initialize().await;
        peer.send(&"x".repeat(2000)).await;
        let reply = peer.receive().await.unwrap();
        assert_eq!(error_code(&reply), Some(RpcError::INVALID_REQUEST.into()));
        assert_eq!(peer.receive().await, None);
    }

    #[tokio::test]
    async fn stop_replies_before_shutting_down() {
        let daemon = test_daemon(FakeTailscale::default(), test_options());
        let mut peer = connect_local(&daemon);
        peer.initialize().await;
        let reply = peer.call(2, "daemon/stop", Value::Null).await;
        assert_eq!(reply["result"], Value::Null);
        tokio::time::timeout(Duration::from_secs(5), daemon.shutdown.notified())
            .await
            .unwrap();
    }

    #[tokio::test]
    async fn websocket_without_origin_serves_json_rpc() {
        let daemon = test_daemon(FakeTailscale::default(), test_options());
        let (server, client) = tokio::io::duplex(65536);
        tokio::spawn(serve_auto(server, Principal::Local, Arc::clone(&daemon)));
        let (mut ws, _) = tokio_tungstenite::client_async("ws://127.0.0.1:6466/", client)
            .await
            .unwrap();
        let params = json!({"client": {"name": "test", "version": "0"}, "revision": REVISION});
        let request = json!({"jsonrpc": "2.0", "id": 1, "method": "initialize", "params": params});
        ws.send(Message::Text(request.to_string().into()))
            .await
            .unwrap();
        let Message::Text(reply) = ws.next().await.unwrap().unwrap() else {
            panic!("expected text frame");
        };
        let value: Value = serde_json::from_str(&reply).unwrap();
        assert_eq!(value["id"], 1);
        assert_eq!(value["result"]["revision"], REVISION);

        ws.send(Message::Text(
            r#"{"jsonrpc":"2.0","id":2,"method":"ping"}"#.into(),
        ))
        .await
        .unwrap();
        let Message::Text(pong) = ws.next().await.unwrap().unwrap() else {
            panic!("expected text frame");
        };
        let pong_value: Value = serde_json::from_str(&pong).unwrap();
        assert_eq!(pong_value["result"], "pong");
    }

    #[tokio::test]
    async fn websocket_with_browser_origin_is_rejected() {
        let daemon = test_daemon(FakeTailscale::default(), test_options());
        let (server, client) = tokio::io::duplex(65536);
        tokio::spawn(serve_auto(server, Principal::Local, Arc::clone(&daemon)));
        let request = tokio_tungstenite::tungstenite::http::Request::builder()
            .uri("ws://127.0.0.1:6466/")
            .header("Host", "127.0.0.1:6466")
            .header("Connection", "Upgrade")
            .header("Upgrade", "websocket")
            .header("Sec-WebSocket-Version", "13")
            .header("Sec-WebSocket-Key", "dGhlIHNhbXBsZSBub25jZQ==")
            .header("Origin", "https://evil.example")
            .body(())
            .unwrap();
        let err = tokio_tungstenite::client_async(request, client)
            .await
            .unwrap_err();
        let tokio_tungstenite::tungstenite::Error::Http(response) = err else {
            panic!("expected http rejection, got {err}");
        };
        assert_eq!(response.status(), StatusCode::FORBIDDEN);
    }
}
