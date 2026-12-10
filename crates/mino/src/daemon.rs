use std::fs::{File, TryLockError};
use std::io::Write;
use std::sync::Arc;
use std::sync::atomic::{AtomicUsize, Ordering};
use std::time::Instant;

use anyhow::{Context, Result, bail};
use interprocess::local_socket::ListenerOptions;
use interprocess::local_socket::tokio::{Listener, Stream, prelude::*};
use serde_json::Value;
use tokio::io::{AsyncBufReadExt, AsyncWriteExt, BufReader};
use tokio::sync::Notify;

use mino_core::VERSION;
use mino_proto::{
    Call, InitializeParams, InitializeResult, PROTOCOL_VERSION, Peer, Request, Response, RpcError,
    StatusResult,
};

use crate::paths::Paths;

pub async fn run(paths: &Paths) -> Result<()> {
    paths
        .ensure_dirs()
        .context("failed to create data directories")?;
    let Some(_lock) = acquire_lock(paths)? else {
        eprintln!("daemon is already running");
        return Ok(());
    };
    remove_stale_socket(paths)?;
    let listener = bind(paths)?;
    eprintln!(
        "daemon {VERSION} started (pid {}, {})",
        std::process::id(),
        paths.socket_display()
    );

    let state = Arc::new(State::default());
    accept_until_shutdown(&listener, &state).await;

    drop(listener);
    eprintln!("daemon stopped");
    Ok(())
}

#[derive(Debug)]
struct State {
    started: Instant,
    clients: AtomicUsize,
    shutdown: Notify,
}

impl Default for State {
    fn default() -> Self {
        Self {
            started: Instant::now(),
            clients: AtomicUsize::new(0),
            shutdown: Notify::new(),
        }
    }
}

fn acquire_lock(paths: &Paths) -> Result<Option<File>> {
    let mut lock = File::options()
        .create(true)
        .truncate(false)
        .write(true)
        .open(paths.lock_file())
        .context("failed to open lock file")?;
    match lock.try_lock() {
        Ok(()) => {}
        Err(TryLockError::WouldBlock) => return Ok(None),
        Err(TryLockError::Error(err)) => return Err(err).context("failed to lock lock file"),
    }
    lock.set_len(0)?;
    writeln!(lock, "{}", std::process::id())?;
    Ok(Some(lock))
}

#[cfg(unix)]
fn remove_stale_socket(paths: &Paths) -> Result<()> {
    let socket = paths.socket();
    if socket.exists() {
        std::fs::remove_file(&socket).context("failed to remove stale socket")?;
    }
    Ok(())
}

#[cfg(windows)]
fn remove_stale_socket(_paths: &Paths) -> Result<()> {
    Ok(())
}

fn bind(paths: &Paths) -> Result<Listener> {
    let listener = ListenerOptions::new()
        .name(paths.socket_name()?)
        .create_tokio()
        .context("failed to open socket")?;
    restrict_socket_to_owner(paths)?;
    Ok(listener)
}

#[cfg(unix)]
fn restrict_socket_to_owner(paths: &Paths) -> Result<()> {
    use std::os::unix::fs::PermissionsExt;
    std::fs::set_permissions(paths.socket(), std::fs::Permissions::from_mode(0o600))
        .context("failed to restrict socket permissions")
}

#[cfg(windows)]
fn restrict_socket_to_owner(_paths: &Paths) -> Result<()> {
    Ok(())
}

async fn accept_until_shutdown(listener: &Listener, state: &Arc<State>) {
    loop {
        tokio::select! {
            conn = listener.accept() => match conn {
                Ok(conn) => spawn_session(conn, Arc::clone(state)),
                Err(err) => eprintln!("failed to accept connection: {err}"),
            },
            () = state.shutdown.notified() => return,
            _ = tokio::signal::ctrl_c() => return,
        }
    }
}

fn spawn_session(conn: Stream, state: Arc<State>) {
    tokio::spawn(async move {
        if let Err(err) = serve(conn, &state).await {
            eprintln!("connection failed: {err:#}");
        }
    });
}

async fn serve(conn: Stream, state: &State) -> Result<()> {
    if !is_same_user(&conn)? {
        bail!("rejected connection from another user");
    }
    let _client = ClientCount::enter(&state.clients);
    let mut session = Session::default();
    let mut conn = BufReader::new(conn);
    let mut line = String::new();

    loop {
        line.clear();
        if conn.read_line(&mut line).await? == 0 {
            return Ok(());
        }
        if line.trim().is_empty() {
            continue;
        }

        let reply = session.handle(&line, state);
        let mut out = serde_json::to_vec(&reply.response)?;
        out.push(b'\n');
        conn.get_mut().write_all(&out).await?;

        if let Next::Shutdown = reply.next {
            state.shutdown.notify_one();
            return Ok(());
        }
    }
}

#[cfg(unix)]
fn is_same_user(conn: &Stream) -> Result<bool> {
    let peer = conn
        .peer_creds()
        .context("failed to read peer credentials")?
        .euid();
    Ok(peer == Some(rustix::process::geteuid().as_raw()))
}

#[cfg(windows)]
fn is_same_user(_conn: &Stream) -> Result<bool> {
    Ok(true)
}

#[derive(Debug)]
struct ClientCount<'a>(&'a AtomicUsize);

impl<'a> ClientCount<'a> {
    fn enter(clients: &'a AtomicUsize) -> Self {
        clients.fetch_add(1, Ordering::SeqCst);
        Self(clients)
    }
}

impl Drop for ClientCount<'_> {
    fn drop(&mut self) {
        self.0.fetch_sub(1, Ordering::SeqCst);
    }
}

#[derive(Debug, Default)]
struct Session {
    is_initialized: bool,
}

#[derive(Debug)]
struct Reply {
    response: Response,
    next: Next,
}

#[derive(Debug)]
enum Next {
    Continue,
    Shutdown,
}

impl Reply {
    fn continue_with(response: Response) -> Self {
        Self {
            response,
            next: Next::Continue,
        }
    }
}

impl Session {
    fn handle(&mut self, line: &str, state: &State) -> Reply {
        match parse_request(line) {
            Ok((id, call)) => self.dispatch(id, call, state),
            Err(response) => Reply::continue_with(response),
        }
    }

    fn dispatch(&mut self, id: u64, call: Call, state: &State) -> Reply {
        if !self.is_initialized && !matches!(call, Call::Initialize(_)) {
            let err = RpcError::new(RpcError::NOT_INITIALIZED, "initialize must come first");
            return Reply::continue_with(Response::err(Some(id), err));
        }
        match call {
            Call::Initialize(params) => Reply::continue_with(self.initialize(id, &params)),
            Call::Ping => Reply::continue_with(Response::ok(id, "pong")),
            Call::Status => Reply::continue_with(Response::ok(id, status(state))),
            Call::Stop => Reply {
                response: Response::ok(id, Value::Null),
                next: Next::Shutdown,
            },
        }
    }

    fn initialize(&mut self, id: u64, params: &InitializeParams) -> Response {
        if params.protocol != PROTOCOL_VERSION {
            let message = format!(
                "protocol mismatch: client {}, daemon {PROTOCOL_VERSION} (daemon {VERSION})",
                params.protocol
            );
            return Response::err(
                Some(id),
                RpcError::new(RpcError::PROTOCOL_MISMATCH, message),
            );
        }
        self.is_initialized = true;
        let daemon = Peer {
            name: "mino-daemon".into(),
            version: VERSION.into(),
        };
        Response::ok(
            id,
            InitializeResult {
                protocol: PROTOCOL_VERSION,
                daemon,
            },
        )
    }
}

fn parse_request(line: &str) -> Result<(u64, Call), Response> {
    let value: Value = serde_json::from_str(line).map_err(|err| {
        Response::err(None, RpcError::new(RpcError::PARSE_ERROR, err.to_string()))
    })?;
    let Some(id) = value.get("id").and_then(Value::as_u64) else {
        return Err(Response::err(
            None,
            RpcError::new(RpcError::INVALID_REQUEST, "missing id"),
        ));
    };
    let request: Request = serde_json::from_value(value).map_err(|err| {
        let message = format!("unknown method: {err}");
        Response::err(Some(id), RpcError::new(RpcError::METHOD_NOT_FOUND, message))
    })?;
    Ok((id, request.call))
}

fn status(state: &State) -> StatusResult {
    StatusResult {
        version: VERSION.into(),
        pid: std::process::id(),
        clients: state.clients.load(Ordering::SeqCst),
        uptime_secs: state.started.elapsed().as_secs(),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn handle(session: &mut Session, line: &str) -> Response {
        session.handle(line, &State::default()).response
    }

    fn error_code(response: &Response) -> Option<i32> {
        response.error.as_ref().map(|err| err.code)
    }

    const INITIALIZE: &str = r#"{"id":1,"method":"initialize","params":{"protocol":1,"client":{"name":"t","version":"0"}}}"#;

    #[test]
    fn requests_before_initialize_are_rejected() {
        let mut session = Session::default();
        let response = handle(&mut session, r#"{"id":1,"method":"ping"}"#);
        assert_eq!(error_code(&response), Some(RpcError::NOT_INITIALIZED));
    }

    #[test]
    fn initialize_with_other_protocol_is_rejected() {
        let mut session = Session::default();
        let line = INITIALIZE.replace(r#""protocol":1"#, r#""protocol":99"#);
        assert_eq!(
            error_code(&handle(&mut session, &line)),
            Some(RpcError::PROTOCOL_MISMATCH)
        );
        assert!(!session.is_initialized);
    }

    #[test]
    fn ping_after_initialize_returns_pong() {
        let mut session = Session::default();
        handle(&mut session, INITIALIZE);
        let response = handle(&mut session, r#"{"id":2,"method":"ping"}"#);
        assert_eq!(response.result, Some(Value::from("pong")));
    }

    #[test]
    fn unknown_method_keeps_request_id() {
        let mut session = Session::default();
        let response = handle(&mut session, r#"{"id":5,"method":"nope"}"#);
        assert_eq!(response.id, Some(5));
        assert_eq!(error_code(&response), Some(RpcError::METHOD_NOT_FOUND));
    }

    #[test]
    fn invalid_json_is_a_parse_error_without_id() {
        let response = handle(&mut Session::default(), "not json");
        assert_eq!(response.id, None);
        assert_eq!(error_code(&response), Some(RpcError::PARSE_ERROR));
    }

    #[test]
    fn stop_requests_shutdown() {
        let mut session = Session::default();
        handle(&mut session, INITIALIZE);
        let reply = session.handle(r#"{"id":2,"method":"daemon/stop"}"#, &State::default());
        assert!(matches!(reply.next, Next::Shutdown));
    }
}
