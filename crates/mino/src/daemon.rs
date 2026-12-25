mod agent;
mod alerts;
mod awake;
mod catalogs;
mod connection;
mod feed;
mod files;
mod git;
mod methods;
mod phones;
mod ports;
mod projects;
mod pull_requests;
mod push;
mod sessions;
mod settings;
mod shell;
mod stored;
mod tailnet;
mod tailscale;
mod terminals;
mod uploads;

use std::ffi::OsStr;
use std::fs::{File, TryLockError};
use std::io::Write;
use std::path::PathBuf;
use std::pin::pin;
use std::sync::atomic::AtomicU64;
use std::sync::{Arc, Mutex, PoisonError};
use std::time::{Duration, SystemTime, UNIX_EPOCH};
use std::{fmt, io};

use anyhow::{Context, Result};
use interprocess::local_socket::ListenerOptions;
use interprocess::local_socket::tokio::{Listener, Stream as LocalStream, prelude::*};
use tokio::sync::{Notify, watch};

use mino_client::{Paths, VERSION};
use mino_proto::{MAX_LINE_BYTES, MachineSettings, Phone, Status, TAILNET_PORT, TailscaleStatus};

use crate::daemon::agent::{Agents, InstalledAgents};
use crate::daemon::catalogs::Catalogs;
use crate::daemon::connection::Principal;
use crate::daemon::phones::Phones;
use crate::daemon::projects::{Projects, SavedProject};
use crate::daemon::push::{Courier, PushServer};
use crate::daemon::sessions::{Sessions, Shared, Summary};
use crate::daemon::settings::Settings;
use crate::daemon::tailnet::{Listeners, WhoisGate};
use crate::daemon::tailscale::{Tailscale, TailscaleCli};
use crate::daemon::terminals::{Shell, Terminals};
use crate::daemon::uploads::Uploads;

const IDLE_TIMEOUT: Duration = Duration::from_secs(45);
const TIDY_EVERY: Duration = Duration::from_hours(24);
const UNSENT_UPLOADS_KEPT: Duration = Duration::from_hours(14 * 24);

#[derive(Debug, Clone)]
pub struct Log(Option<Arc<Mutex<File>>>);

impl Log {
    pub fn stderr() -> Self {
        Self(None)
    }

    pub fn open(paths: &Paths) -> io::Result<Self> {
        paths.ensure_dirs()?;
        let file = File::options()
            .create(true)
            .append(true)
            .open(paths.log_file())?;
        Ok(Self(Some(Arc::new(Mutex::new(file)))))
    }

    pub fn line(&self, message: fmt::Arguments<'_>) {
        let Some(file) = &self.0 else {
            eprintln!("{message}");
            return;
        };
        let mut file = file.lock().unwrap_or_else(PoisonError::into_inner);
        let _ = writeln!(file, "{message}");
    }
}

pub async fn run(paths: &Paths, log: Log) -> Result<()> {
    paths
        .ensure_dirs()
        .context("failed to create data directories")?;
    let Some(_lock) = acquire_lock(paths)? else {
        log.line(format_args!("daemon is already running"));
        return Ok(());
    };
    tokio::fs::write(paths.pid_file(), std::process::id().to_string())
        .await
        .context("failed to write pid file")?;
    let listener = bind(paths)?;
    let saved = Saved::load(paths, &log).await;
    let programs = Programs {
        tailscale: Box::new(TailscaleCli),
        agents: Arc::new(InstalledAgents::default()),
        shell: Shell::Login,
        courier: Box::new(PushServer::default()),
    };
    let daemon = Arc::new(Daemon::new(
        paths.clone(),
        saved,
        programs,
        Options::default(),
        log,
    ));
    daemon.log.line(format_args!(
        "daemon {VERSION} started (pid {}, {})",
        std::process::id(),
        paths.socket_display()
    ));

    let supervisor = tokio::spawn(tailnet::supervise(Arc::clone(&daemon)));
    let awake = tokio::spawn(awake::keep_awake_while_working(Arc::clone(&daemon)));
    let alerts = tokio::spawn(alerts::follow(Arc::clone(&daemon)));
    let pull_requests = tokio::spawn(pull_requests::follow(Arc::clone(&daemon)));
    let tidying = tokio::spawn(tidy(Arc::clone(&daemon)));
    accept_until_shutdown(&listener, &daemon).await;
    supervisor.abort();
    awake.abort();
    alerts.abort();
    pull_requests.abort();
    tidying.abort();
    tailnet::stop(&daemon).await;
    daemon.terminals.close_all();
    daemon.sessions.close().await;
    daemon.log.line(format_args!("daemon stopped"));
    Ok(())
}

#[derive(Debug)]
struct Daemon {
    paths: Paths,
    options: Options,
    log: Log,
    tailscale: Box<dyn Tailscale>,
    projects: Arc<Projects>,
    uploads: Arc<Uploads>,
    phones: Phones,
    courier: Box<dyn Courier>,
    sessions: Sessions,
    terminals: Terminals,
    catalogs: Catalogs,
    status: watch::Sender<Status>,
    machine: watch::Sender<MachineSettings>,
    settings: tokio::sync::Mutex<Settings>,
    listeners: tokio::sync::Mutex<Listeners>,
    whois: WhoisGate,
    shutdown: Notify,
    next_connection: AtomicU64,
}

#[derive(Debug)]
struct Programs {
    tailscale: Box<dyn Tailscale>,
    agents: Arc<dyn Agents>,
    shell: Shell,
    courier: Box<dyn Courier>,
}

#[derive(Debug, Default)]
struct Saved {
    settings: Settings,
    projects: Vec<SavedProject>,
    phones: Vec<Phone>,
    sessions: Vec<Summary>,
}

impl Saved {
    async fn load(paths: &Paths, log: &Log) -> Self {
        Self {
            settings: kept(stored::load(&paths.settings_file()).await, log),
            projects: kept(stored::load(&projects_file(paths)).await, log),
            phones: kept(stored::load(&phones_file(paths)).await, log),
            sessions: kept(sessions::load_all(&sessions_dir(paths)).await, log),
        }
    }
}

#[derive(Debug, Clone, Copy)]
struct Options {
    idle_timeout: Duration,
    max_line_bytes: usize,
    tailnet_port: u16,
}

impl Default for Options {
    fn default() -> Self {
        Self {
            idle_timeout: IDLE_TIMEOUT,
            max_line_bytes: MAX_LINE_BYTES,
            tailnet_port: TAILNET_PORT,
        }
    }
}

impl Daemon {
    fn new(paths: Paths, saved: Saved, programs: Programs, options: Options, log: Log) -> Self {
        let projects = Arc::new(Projects::new(projects_file(&paths), saved.projects));
        let uploads = Arc::new(Uploads::new(paths.data.join("uploads")));
        let status = watch::Sender::new(Status {
            version: VERSION.into(),
            pid: std::process::id(),
            started_at_secs: unix_now_secs(),
            clients: 0,
            tailscale: TailscaleStatus::default(),
            is_isolated: paths.is_isolated,
            limits: Vec::new(),
        });
        let shared = Shared {
            root: sessions_dir(&paths),
            agents: Arc::clone(&programs.agents),
            projects: Arc::clone(&projects),
            uploads: Arc::clone(&uploads),
            log: log.clone(),
            pull_request_check: Notify::new(),
            list: watch::Sender::default(),
            status: status.clone(),
        };
        let phones = Phones::new(phones_file(&paths), saved.phones);
        let worktrees = paths.data.join("worktrees");
        let machine = saved.settings.machine(&paths);
        Self {
            paths,
            options,
            log,
            tailscale: programs.tailscale,
            projects,
            uploads,
            phones,
            courier: programs.courier,
            sessions: Sessions::new(shared, worktrees, saved.sessions),
            terminals: Terminals::new(programs.shell),
            catalogs: Catalogs::new(programs.agents),
            status,
            machine: watch::Sender::new(machine),
            settings: tokio::sync::Mutex::new(saved.settings),
            listeners: tokio::sync::Mutex::default(),
            whois: WhoisGate::default(),
            shutdown: Notify::new(),
            next_connection: AtomicU64::new(1),
        }
    }
}

async fn tidy(daemon: Arc<Daemon>) {
    let mut every_day = tokio::time::interval(TIDY_EVERY);
    loop {
        every_day.tick().await;
        daemon.sessions.sweep_worktrees(&daemon.terminals).await;
        let sent_before = SystemTime::now()
            .checked_sub(UNSENT_UPLOADS_KEPT)
            .unwrap_or(UNIX_EPOCH);
        daemon.uploads.sweep(sent_before).await;
    }
}

fn projects_file(paths: &Paths) -> PathBuf {
    paths.data.join("projects.json")
}

fn phones_file(paths: &Paths) -> PathBuf {
    paths.data.join("phones.json")
}

fn sessions_dir(paths: &Paths) -> PathBuf {
    paths.data.join("sessions")
}

fn kept<T: Default>(loaded: Result<T>, log: &Log) -> T {
    loaded.unwrap_or_else(|err| {
        log.line(format_args!("ignoring saved state: {err:#}"));
        T::default()
    })
}

fn acquire_lock(paths: &Paths) -> Result<Option<File>> {
    let lock = File::options()
        .create(true)
        .truncate(false)
        .write(true)
        .open(paths.lock_file())
        .context("failed to open lock file")?;
    match lock.try_lock() {
        Ok(()) => Ok(Some(lock)),
        Err(TryLockError::WouldBlock) => Ok(None),
        Err(TryLockError::Error(err)) => Err(err).context("failed to lock lock file"),
    }
}

#[cfg(unix)]
fn bind(paths: &Paths) -> Result<Listener> {
    use std::os::unix::fs::PermissionsExt;

    let socket = paths.socket();
    if socket.exists() {
        std::fs::remove_file(&socket).context("failed to remove stale socket")?;
    }
    let listener = ListenerOptions::new()
        .name(paths.socket_name()?)
        .create_tokio()
        .context("failed to open socket")?;
    std::fs::set_permissions(&socket, std::fs::Permissions::from_mode(0o600))
        .context("failed to restrict socket permissions")?;
    Ok(listener)
}

#[cfg(windows)]
fn bind(paths: &Paths) -> Result<Listener> {
    use interprocess::os::windows::local_socket::ListenerOptionsExt;
    use interprocess::os::windows::security_descriptor::SecurityDescriptor;
    use widestring::U16CString;

    let sid = current_user_sid()?;
    let sddl = U16CString::from_str(format!("O:{sid}D:P(A;;GA;;;{sid})(A;;GA;;;SY)"))
        .context("invalid pipe security descriptor")?;
    let descriptor = SecurityDescriptor::deserialize(&sddl)
        .context("failed to build pipe security descriptor")?;
    ListenerOptions::new()
        .name(paths.socket_name()?)
        .security_descriptor(descriptor)
        .create_tokio()
        .context("failed to open named pipe")
}

#[cfg(windows)]
fn current_user_sid() -> Result<String> {
    let output = command("whoami")
        .args(["/user", "/fo", "csv", "/nh"])
        .output()
        .context("failed to run whoami")?;
    let text = String::from_utf8_lossy(&output.stdout);
    parse_sid(&text)
        .map(str::to_owned)
        .context("failed to read the current user sid")
}

#[cfg(windows)]
fn parse_sid(output: &str) -> Option<&str> {
    let sid = output.trim().rsplit(',').next()?.trim_matches('"');
    sid.starts_with("S-1-").then_some(sid)
}

async fn accept_until_shutdown(listener: &Listener, daemon: &Arc<Daemon>) {
    let mut terminated = pin!(terminated());
    loop {
        tokio::select! {
            accepted = listener.accept() => match accepted {
                Ok(stream) => spawn_local(stream, Arc::clone(daemon)),
                Err(err) => daemon.log.line(format_args!("failed to accept connection: {err}")),
            },
            () = daemon.shutdown.notified() => return,
            _ = tokio::signal::ctrl_c() => return,
            () = &mut terminated => return,
        }
    }
}

#[cfg(unix)]
async fn terminated() {
    use tokio::signal::unix::{SignalKind, signal};

    match signal(SignalKind::terminate()) {
        Ok(mut signals) => {
            signals.recv().await;
        }
        Err(_) => std::future::pending().await,
    }
}

#[cfg(windows)]
async fn terminated() {
    std::future::pending::<()>().await;
}

fn spawn_local(stream: LocalStream, daemon: Arc<Daemon>) {
    tokio::spawn(async move {
        match is_same_user(&stream) {
            Ok(true) => connection::serve(stream, Principal::Local, daemon).await,
            Ok(false) => daemon
                .log
                .line(format_args!("rejected local connection from another user")),
            Err(err) => daemon
                .log
                .line(format_args!("failed to read peer credentials: {err}")),
        }
    });
}

#[cfg(unix)]
fn is_same_user(stream: &LocalStream) -> io::Result<bool> {
    let peer = stream.peer_creds()?.euid();
    Ok(peer == Some(rustix::process::geteuid().as_raw()))
}

#[cfg(windows)]
#[expect(
    clippy::unnecessary_wraps,
    reason = "the pipe's access control list admits only this user, so there is nothing to check per connection"
)]
fn is_same_user(_stream: &LocalStream) -> io::Result<bool> {
    Ok(true)
}

#[cfg(unix)]
fn command(program: impl AsRef<OsStr>) -> std::process::Command {
    std::process::Command::new(program)
}

#[cfg(windows)]
fn command(program: impl AsRef<OsStr>) -> std::process::Command {
    use std::os::windows::process::CommandExt;
    const CREATE_NO_WINDOW: u32 = 0x0800_0000;
    let mut cmd = std::process::Command::new(program);
    cmd.creation_flags(CREATE_NO_WINDOW);
    cmd
}

#[cfg(windows)]
fn powershell(script: &str) -> tokio::process::Command {
    use base64::Engine;
    use base64::engine::general_purpose::STANDARD;

    let utf16: Vec<u8> = script.encode_utf16().flat_map(u16::to_le_bytes).collect();
    let mut cmd = tokio::process::Command::from(command("powershell"));
    cmd.args([
        "-NoProfile",
        "-NonInteractive",
        "-EncodedCommand",
        &STANDARD.encode(utf16),
    ]);
    cmd
}

fn shortened(text: &str, max_chars: usize) -> String {
    if text.chars().count() <= max_chars {
        return text.to_owned();
    }
    let cut: String = text.chars().take(max_chars).collect();
    cut.rsplit_once(char::is_whitespace)
        .map_or(cut.as_str(), |(words, _)| words)
        .to_owned()
}

fn unix_now_secs() -> u64 {
    unix_now_ms() / 1000
}

fn unix_now_ms() -> u64 {
    let elapsed = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default();
    u64::try_from(elapsed.as_millis()).unwrap_or(u64::MAX)
}

#[cfg(test)]
mod tests {
    use std::collections::VecDeque;
    use std::net::SocketAddr;
    use std::sync::atomic::Ordering;

    use serde_json::{Value, json};
    use tokio::io::{
        AsyncBufReadExt, AsyncWriteExt, BufReader, DuplexStream, Lines, ReadHalf, WriteHalf,
    };
    use tokio::sync::mpsc;

    use mino_proto::REVISION;

    use super::*;
    use crate::daemon::push::{Delivery, Push};
    use crate::daemon::tailscale::{BoxFuture, Node, Snapshot, Whois};

    const RECEIVE_TIMEOUT: Duration = Duration::from_secs(5);
    static NEXT_DIR: AtomicU64 = AtomicU64::new(1);

    #[derive(Debug, Clone)]
    pub(super) struct FakeTailscale {
        pub(super) snapshot: Snapshot,
        pub(super) whois: Whois,
        pub(super) delay: Duration,
    }

    impl Default for FakeTailscale {
        fn default() -> Self {
            Self {
                snapshot: Snapshot {
                    login: "me@example.com".into(),
                    own: node("n1", "laptop", 1, "127.0.0.1"),
                    peers: Vec::new(),
                },
                whois: Whois {
                    login: "me@example.com".into(),
                    node: "phone".into(),
                    tags: Vec::new(),
                },
                delay: Duration::ZERO,
            }
        }
    }

    impl Tailscale for FakeTailscale {
        fn status(&self) -> BoxFuture<'_, Result<Snapshot>> {
            Box::pin(async {
                tokio::time::sleep(self.delay).await;
                Ok(self.snapshot.clone())
            })
        }

        fn whois(&self, _peer: SocketAddr) -> BoxFuture<'_, Result<Whois>> {
            Box::pin(async { Ok(self.whois.clone()) })
        }
    }

    pub(super) fn node(id: &str, name: &str, user: u64, address: &str) -> Node {
        Node {
            id: id.into(),
            name: name.into(),
            os: "linux".into(),
            user,
            addresses: vec![address.parse().unwrap()],
            is_online: true,
            tags: Vec::new(),
        }
    }

    pub(super) fn test_options() -> Options {
        Options {
            idle_timeout: Duration::from_secs(5),
            max_line_bytes: 1024,
            tailnet_port: 0,
        }
    }

    pub(super) fn scratch_dir() -> PathBuf {
        let dir = std::env::temp_dir().join(format!(
            "mino-unit-{}-{}",
            std::process::id(),
            NEXT_DIR.fetch_add(1, Ordering::Relaxed)
        ));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();
        dunce::canonicalize(&dir).unwrap()
    }

    #[derive(Debug, Clone)]
    pub(super) struct FakeCourier {
        pub(super) pushes: mpsc::UnboundedSender<Push>,
        pub(super) answers: Arc<Mutex<VecDeque<Delivery>>>,
    }

    impl Default for FakeCourier {
        fn default() -> Self {
            Self {
                pushes: mpsc::unbounded_channel().0,
                answers: Arc::default(),
            }
        }
    }

    impl Courier for FakeCourier {
        fn deliver(&self, push: Push) -> BoxFuture<'_, Result<Delivery>> {
            let _ = self.pushes.send(push);
            let answer = self.answers.lock().unwrap().pop_front();
            Box::pin(async move { Ok(answer.unwrap_or(Delivery::Accepted)) })
        }
    }

    pub(super) fn test_daemon(tailscale: FakeTailscale, options: Options) -> Arc<Daemon> {
        test_daemon_with(tailscale, FakeCourier::default(), options)
    }

    pub(super) fn test_daemon_with(
        tailscale: FakeTailscale,
        courier: FakeCourier,
        options: Options,
    ) -> Arc<Daemon> {
        let programs = Programs {
            tailscale: Box::new(tailscale),
            agents: Arc::new(InstalledAgents::default()),
            shell: test_shell(),
            courier: Box::new(courier),
        };
        Arc::new(Daemon::new(
            Paths::at(scratch_dir()),
            Saved::default(),
            programs,
            options,
            Log::stderr(),
        ))
    }

    #[derive(Debug)]
    pub(super) struct TestPeer {
        lines: Lines<BufReader<ReadHalf<DuplexStream>>>,
        writer: WriteHalf<DuplexStream>,
    }

    impl TestPeer {
        pub(super) fn new(stream: DuplexStream) -> Self {
            let (reader, writer) = tokio::io::split(stream);
            Self {
                lines: BufReader::new(reader).lines(),
                writer,
            }
        }

        pub(super) async fn send(&mut self, line: &str) {
            self.writer
                .write_all(format!("{line}\n").as_bytes())
                .await
                .unwrap();
        }

        pub(super) async fn receive(&mut self) -> Option<Value> {
            let line = tokio::time::timeout(RECEIVE_TIMEOUT, self.lines.next_line())
                .await
                .expect("daemon answered in time")
                .ok()??;
            Some(serde_json::from_str(&line).unwrap())
        }

        pub(super) async fn call(&mut self, id: u64, method: &str, params: Value) -> Value {
            let request = json!({"jsonrpc": "2.0", "id": id, "method": method, "params": params});
            self.send(&request.to_string()).await;
            self.receive().await.unwrap()
        }

        pub(super) async fn initialize(&mut self) -> Value {
            let params = json!({"client": {"name": "test", "version": "0"}, "revision": REVISION});
            self.call(1, "initialize", params).await
        }
    }

    #[cfg(unix)]
    fn test_shell() -> Shell {
        Shell::Program("/bin/sh".into())
    }

    #[cfg(windows)]
    fn test_shell() -> Shell {
        Shell::Login
    }

    pub(super) fn connect_local(daemon: &Arc<Daemon>) -> TestPeer {
        let (client, server) = tokio::io::duplex(64 * 1024);
        tokio::spawn(connection::serve(
            server,
            Principal::Local,
            Arc::clone(daemon),
        ));
        TestPeer::new(client)
    }

    #[cfg(windows)]
    #[test]
    fn sid_is_read_from_whoami_csv() {
        let output = "\"desktop-1\\me\",\"S-1-5-21-1-2-3-1001\"\r\n";
        assert_eq!(parse_sid(output), Some("S-1-5-21-1-2-3-1001"));
        assert_eq!(parse_sid("\"whoami failed\""), None);
    }
}
