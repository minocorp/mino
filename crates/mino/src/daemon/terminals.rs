use std::collections::{HashMap, VecDeque};
use std::io::{ErrorKind, Read, Write};
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex, MutexGuard, PoisonError, mpsc};
use std::{fmt, thread};

use anyhow::{Context, Result, bail};
use base64::Engine;
use base64::engine::general_purpose::STANDARD;
use portable_pty::{Child, ChildKiller, CommandBuilder, MasterPty, PtySize, native_pty_system};
use tokio::sync::broadcast;
use uuid::Uuid;

use mino_proto::{Terminal, TerminalEvent, TerminalSize};

use crate::daemon::shell::{self, Environment};

const MAX_PER_SESSION: usize = 8;
const SCROLLBACK_BYTES: usize = 2 * 1024 * 1024;
const READ_BYTES: usize = 64 * 1024;
const EVENTS_CAPACITY: usize = 256;

#[derive(Debug, Clone)]
pub enum Shell {
    Login,
    #[cfg_attr(
        not(all(test, unix)),
        expect(
            dead_code,
            reason = "unix tests start a plain shell instead of the login shell"
        )
    )]
    Program(PathBuf),
}

#[derive(Debug)]
pub struct Terminals {
    shell: Shell,
    open: Registry,
    opening: tokio::sync::Mutex<()>,
}

pub struct LiveTerminal {
    terminal: Terminal,
    master: Mutex<Box<dyn MasterPty + Send>>,
    killer: Mutex<Box<dyn ChildKiller + Send + Sync>>,
    input: mpsc::Sender<Vec<u8>>,
    screen: Mutex<Screen>,
}

impl fmt::Debug for LiveTerminal {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.debug_struct("LiveTerminal")
            .field("terminal", &self.terminal)
            .finish_non_exhaustive()
    }
}

impl Terminals {
    pub fn new(shell: Shell) -> Self {
        Self {
            shell,
            open: Registry::default(),
            opening: tokio::sync::Mutex::new(()),
        }
    }

    pub async fn open(&self, session: &str, folder: &Path, size: TerminalSize) -> Result<Terminal> {
        let _opening = self.opening.lock().await;
        let taken: Vec<u32> = self
            .list(session)
            .iter()
            .map(|known| known.number)
            .collect();
        if taken.len() >= MAX_PER_SESSION {
            bail!("a session can have at most {MAX_PER_SESSION} terminals");
        }
        let terminal = Terminal {
            id: Uuid::new_v4().to_string(),
            session: session.to_owned(),
            number: first_free(&taken),
        };
        let launch = Launch {
            command: command_of(&self.shell, shell::environment().await, folder),
            size,
        };
        let registry = self.open.clone();
        let opened = tokio::task::spawn_blocking(move || start(terminal, launch, &registry));
        let live = opened.await.context("failed to open a terminal")??;
        Ok(live.terminal.clone())
    }

    pub fn list(&self, session: &str) -> Vec<Terminal> {
        let mut terminals: Vec<Terminal> = self
            .open
            .lock()
            .values()
            .filter(|live| live.terminal.session == session)
            .map(|live| live.terminal.clone())
            .collect();
        terminals.sort_by_key(|terminal| terminal.number);
        terminals
    }

    pub fn get(&self, id: &str) -> Result<Arc<LiveTerminal>> {
        self.open
            .lock()
            .get(id)
            .cloned()
            .context("unknown terminal")
    }

    pub fn write(&self, id: &str, data: &str) -> Result<()> {
        self.get(id)?.write(data)
    }

    pub fn resize(&self, id: &str, size: TerminalSize) -> Result<()> {
        self.get(id)?.resize(size)
    }

    pub fn close(&self, id: &str) -> Result<()> {
        let live = self.open.lock().remove(id).context("unknown terminal")?;
        live.kill();
        Ok(())
    }

    pub fn close_session(&self, session: &str) {
        let mut open = self.open.lock();
        let closing: Vec<String> = open
            .values()
            .filter(|live| live.terminal.session == session)
            .map(|live| live.terminal.id.clone())
            .collect();
        for id in closing {
            if let Some(live) = open.remove(&id) {
                live.kill();
            }
        }
    }

    pub fn close_all(&self) {
        for (_, live) in self.open.lock().drain() {
            live.kill();
        }
    }
}

impl LiveTerminal {
    pub fn subscribe(&self) -> (TerminalEvent, broadcast::Receiver<TerminalEvent>) {
        let screen = locked(&self.screen);
        let snapshot = TerminalEvent::Snapshot {
            data: screen.scrollback.to_base64(),
        };
        (snapshot, screen.events.subscribe())
    }

    fn write(&self, data: &str) -> Result<()> {
        self.input
            .send(data.as_bytes().to_vec())
            .ok()
            .context("the terminal has closed")
    }

    fn resize(&self, size: TerminalSize) -> Result<()> {
        locked(&self.master)
            .resize(pty_size(size))
            .context("failed to resize the terminal")
    }

    fn kill(&self) {
        let _ = locked(&self.killer).kill();
    }

    fn show(&self, bytes: &[u8]) {
        let mut screen = locked(&self.screen);
        screen.scrollback.push(bytes);
        let _ = screen.events.send(TerminalEvent::Output {
            data: STANDARD.encode(bytes),
        });
    }

    fn finish(&self) {
        let _ = locked(&self.screen).events.send(TerminalEvent::Exited);
    }
}

#[derive(Debug, Clone, Default)]
struct Registry(Arc<Mutex<HashMap<String, Arc<LiveTerminal>>>>);

impl Registry {
    fn lock(&self) -> MutexGuard<'_, HashMap<String, Arc<LiveTerminal>>> {
        locked(&self.0)
    }
}

#[derive(Debug)]
struct Screen {
    scrollback: Scrollback,
    events: broadcast::Sender<TerminalEvent>,
}

#[derive(Debug)]
struct Scrollback {
    bytes: VecDeque<u8>,
    limit: usize,
}

impl Scrollback {
    fn new(limit: usize) -> Self {
        Self {
            bytes: VecDeque::new(),
            limit,
        }
    }

    fn push(&mut self, bytes: &[u8]) {
        self.bytes.extend(bytes);
        if self.bytes.len() <= self.limit {
            return;
        }
        let overflow = self.bytes.len() - self.limit;
        let is_cut_at_line_start = self.bytes[overflow - 1] == b'\n';
        self.bytes.drain(..overflow);
        if is_cut_at_line_start {
            return;
        }
        if let Some(end) = self.bytes.iter().position(|byte| *byte == b'\n') {
            self.bytes.drain(..=end);
        }
    }

    fn to_base64(&self) -> String {
        let (front, back) = self.bytes.as_slices();
        STANDARD.encode([front, back].concat())
    }
}

#[derive(Debug)]
struct Launch {
    command: CommandBuilder,
    size: TerminalSize,
}

fn start(terminal: Terminal, launch: Launch, registry: &Registry) -> Result<Arc<LiveTerminal>> {
    let pair = native_pty_system()
        .openpty(pty_size(launch.size))
        .context("failed to open a terminal")?;
    let child = pair
        .slave
        .spawn_command(launch.command)
        .context("failed to start the shell")?;
    drop(pair.slave);
    let reader = pair.master.try_clone_reader()?;
    let writer = pair.master.take_writer()?;
    let (input, typed) = mpsc::channel();
    let live = Arc::new(LiveTerminal {
        terminal,
        killer: Mutex::new(child.clone_killer()),
        master: Mutex::new(pair.master),
        input,
        screen: Mutex::new(Screen {
            scrollback: Scrollback::new(SCROLLBACK_BYTES),
            events: broadcast::Sender::new(EVENTS_CAPACITY),
        }),
    });
    registry
        .lock()
        .insert(live.terminal.id.clone(), Arc::clone(&live));
    thread::Builder::new()
        .name("terminal input".into())
        .spawn(move || send_input(writer, &typed))
        .context("failed to start the terminal")?;
    let pumped = Arc::clone(&live);
    let registry = registry.clone();
    thread::Builder::new()
        .name("terminal output".into())
        .spawn(move || pump_output(&pumped, reader, child, &registry))
        .context("failed to start the terminal")?;
    Ok(live)
}

fn send_input(mut writer: Box<dyn Write + Send>, typed: &mpsc::Receiver<Vec<u8>>) {
    for bytes in typed {
        if writer
            .write_all(&bytes)
            .and_then(|()| writer.flush())
            .is_err()
        {
            return;
        }
    }
}

fn pump_output(
    live: &LiveTerminal,
    mut reader: Box<dyn Read + Send>,
    mut child: Box<dyn Child + Send + Sync>,
    registry: &Registry,
) {
    let mut buffer = vec![0; READ_BYTES];
    loop {
        match reader.read(&mut buffer) {
            Ok(0) => break,
            Ok(read) => live.show(&buffer[..read]),
            Err(err) if err.kind() == ErrorKind::Interrupted => {}
            Err(_) => break,
        }
    }
    let _ = child.wait();
    registry.lock().remove(&live.terminal.id);
    live.finish();
}

fn command_of(shell: &Shell, environment: &Environment, folder: &Path) -> CommandBuilder {
    let mut command = match shell {
        Shell::Login => login_shell(environment),
        Shell::Program(program) => CommandBuilder::new(program),
    };
    command.env_clear();
    for (name, value) in environment {
        command.env(name, value);
    }
    command.env("TERM", "xterm-256color");
    command.env("COLORTERM", "truecolor");
    command.env("TERM_PROGRAM", "mino");
    command.cwd(folder);
    command
}

#[cfg(unix)]
fn login_shell(environment: &Environment) -> CommandBuilder {
    let shell = environment
        .get(std::ffi::OsStr::new("SHELL"))
        .cloned()
        .unwrap_or_else(|| "/bin/sh".into());
    let mut command = CommandBuilder::new(shell);
    command.arg("-l");
    command
}

#[cfg(windows)]
fn login_shell(_environment: &Environment) -> CommandBuilder {
    let mut command = CommandBuilder::new("powershell.exe");
    command.arg("-NoLogo");
    command
}

fn first_free(taken: &[u32]) -> u32 {
    (1..=u32::MAX)
        .find(|number| !taken.contains(number))
        .unwrap_or(u32::MAX)
}

fn pty_size(size: TerminalSize) -> PtySize {
    PtySize {
        rows: size.rows.max(1),
        cols: size.cols.max(1),
        pixel_width: 0,
        pixel_height: 0,
    }
}

fn locked<T>(mutex: &Mutex<T>) -> MutexGuard<'_, T> {
    mutex.lock().unwrap_or_else(PoisonError::into_inner)
}

#[cfg(test)]
mod tests {
    #[cfg(unix)]
    use std::time::Duration;

    use super::*;
    #[cfg(unix)]
    use crate::daemon::tests::scratch_dir;

    #[cfg(unix)]
    const SIZE: TerminalSize = TerminalSize { cols: 80, rows: 24 };
    #[cfg(unix)]
    const WAIT: Duration = Duration::from_secs(10);

    #[cfg(unix)]
    fn terminals() -> Terminals {
        Terminals::new(Shell::Program("/bin/sh".into()))
    }

    #[cfg(unix)]
    async fn output_until(events: &mut broadcast::Receiver<TerminalEvent>, wanted: &str) {
        let mut seen = Vec::new();
        let reading = async {
            while !String::from_utf8_lossy(&seen).contains(wanted) {
                if let TerminalEvent::Output { data } = events.recv().await.unwrap() {
                    seen.extend(STANDARD.decode(data).unwrap());
                }
            }
        };
        tokio::time::timeout(WAIT, reading)
            .await
            .expect("the terminal printed in time");
    }

    #[test]
    fn scrollback_keeps_whole_lines() {
        let mut scrollback = Scrollback::new(10);
        scrollback.push(b"one\ntwo\nthree\n");
        assert_eq!(scrollback.to_base64(), STANDARD.encode("two\nthree\n"));
        scrollback.push(b"four-four\n");
        assert_eq!(scrollback.to_base64(), STANDARD.encode("four-four\n"));
    }

    #[test]
    fn scrollback_keeps_a_long_line_it_cannot_split() {
        let mut scrollback = Scrollback::new(4);
        scrollback.push(b"abcdefgh");
        assert_eq!(scrollback.to_base64(), STANDARD.encode("efgh"));
    }

    #[cfg(unix)]
    #[tokio::test]
    async fn terminals_run_what_is_written() {
        let terminals = terminals();
        let terminal = terminals.open("s1", &scratch_dir(), SIZE).await.unwrap();
        let (_, mut events) = terminals.get(&terminal.id).unwrap().subscribe();
        terminals
            .write(&terminal.id, "echo mino-$((40 + 2))\n")
            .unwrap();
        output_until(&mut events, "mino-42").await;
        terminals.close_all();
    }

    #[cfg(unix)]
    #[tokio::test]
    async fn terminals_start_in_the_session_folder() {
        let terminals = terminals();
        let folder = scratch_dir();
        let terminal = terminals.open("s1", &folder, SIZE).await.unwrap();
        let (_, mut events) = terminals.get(&terminal.id).unwrap().subscribe();
        terminals.write(&terminal.id, "pwd -P\n").unwrap();
        let name = folder.file_name().unwrap().to_string_lossy().into_owned();
        output_until(&mut events, &format!("{name}\r\n")).await;
        terminals.close_all();
    }

    #[cfg(unix)]
    #[tokio::test]
    async fn exited_terminals_are_forgotten() {
        let terminals = terminals();
        let terminal = terminals.open("s1", &scratch_dir(), SIZE).await.unwrap();
        let (_, mut events) = terminals.get(&terminal.id).unwrap().subscribe();
        terminals.write(&terminal.id, "exit\n").unwrap();
        let exited = async { while events.recv().await.unwrap() != TerminalEvent::Exited {} };
        tokio::time::timeout(WAIT, exited).await.unwrap();
        assert_eq!(terminals.list("s1"), Vec::new());
    }

    #[cfg(unix)]
    #[tokio::test]
    async fn closing_a_session_closes_only_its_terminals() {
        let terminals = terminals();
        let folder = scratch_dir();
        terminals.open("s1", &folder, SIZE).await.unwrap();
        terminals.open("s1", &folder, SIZE).await.unwrap();
        terminals.open("s2", &folder, SIZE).await.unwrap();
        terminals.close_session("s1");
        assert_eq!(terminals.list("s1"), Vec::new());
        assert_eq!(terminals.list("s2").len(), 1);
        terminals.close_all();
    }

    #[cfg(unix)]
    #[tokio::test]
    async fn new_terminals_take_the_first_free_number() {
        let terminals = terminals();
        let folder = scratch_dir();
        let first = terminals.open("s1", &folder, SIZE).await.unwrap();
        terminals.open("s1", &folder, SIZE).await.unwrap();
        terminals.close(&first.id).unwrap();
        let third = terminals.open("s1", &folder, SIZE).await.unwrap();
        assert_eq!(third.number, 1);
        let numbers: Vec<u32> = terminals.list("s1").iter().map(|t| t.number).collect();
        assert_eq!(numbers, [1, 2]);
        terminals.close_all();
    }

    #[cfg(unix)]
    #[tokio::test]
    async fn sessions_have_a_terminal_limit() {
        let terminals = terminals();
        let folder = scratch_dir();
        for _ in 0..MAX_PER_SESSION {
            terminals.open("s1", &folder, SIZE).await.unwrap();
        }
        let err = terminals.open("s1", &folder, SIZE).await.unwrap_err();
        assert_eq!(err.to_string(), "a session can have at most 8 terminals");
        terminals.close_all();
    }
}
