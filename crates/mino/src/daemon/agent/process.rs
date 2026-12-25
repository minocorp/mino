use std::process::Stdio;
use std::time::Duration;
use std::{fmt, io};

use anyhow::{Context, Result};
use serde_json::Value;
use tokio::io::{AsyncBufReadExt, AsyncReadExt, AsyncWriteExt, BufReader, Lines};
use tokio::process::{Child, ChildStderr, ChildStdin, ChildStdout, Command};
use tokio::sync::mpsc;
use tokio::task::JoinHandle;
use tokio::time::Instant;

use mino_proto::Outcome;

use crate::daemon::agent::mcp::McpSession;
use crate::daemon::agent::{Input, Output};

const OUTPUT_CAPACITY: usize = 256;
const STDERR_MAX_BYTES: usize = 2_000;
const CLOSE_TIMEOUT: Duration = Duration::from_secs(5);
const STOP_TIMEOUT: Duration = Duration::from_secs(8);
const IDLE_TIMEOUT: Duration = Duration::from_mins(30);

pub trait Protocol: fmt::Debug + Send {
    fn open(&mut self) -> Effects;
    fn accept(&mut self, input: Input) -> Effects;
    fn receive(&mut self, message: &Value) -> Effects;
    fn close(&mut self) -> Effects;
    fn is_busy(&self) -> bool;
    fn model(&self) -> Option<&str> {
        None
    }
}

#[derive(Debug, Default, PartialEq)]
pub struct Effects {
    pub send: Vec<Value>,
    pub emit: Vec<Output>,
}

impl Effects {
    pub fn send(message: Value) -> Self {
        Self {
            send: vec![message],
            emit: Vec::new(),
        }
    }

    pub fn emit(output: Output) -> Self {
        Self::emit_all(vec![output])
    }

    pub fn emit_all(emit: Vec<Output>) -> Self {
        Self {
            send: Vec::new(),
            emit,
        }
    }

    pub fn finished(outcome: Outcome) -> Self {
        Self::emit(Output::Finished { outcome })
    }

    pub fn and(mut self, other: Self) -> Self {
        self.send.extend(other.send);
        self.emit.extend(other.emit);
        self
    }

    fn is_finish(&self) -> bool {
        self.emit
            .iter()
            .any(|output| matches!(output, Output::Finished { .. }))
    }
}

impl FromIterator<Self> for Effects {
    fn from_iter<I: IntoIterator<Item = Self>>(effects: I) -> Self {
        effects.into_iter().fold(Self::default(), Self::and)
    }
}

#[derive(Debug)]
pub struct Sideband {
    pub outputs: mpsc::UnboundedReceiver<Output>,
    pub mcp: Option<McpSession>,
    pub turn_done: Option<mpsc::UnboundedSender<String>>,
}

#[derive(Debug)]
pub struct AgentProcess {
    pub input: mpsc::UnboundedSender<Input>,
    pub output: mpsc::Receiver<Output>,
    pub task: JoinHandle<()>,
}

impl AgentProcess {
    pub fn start(cmd: Command, protocol: Box<dyn Protocol>) -> Result<Self> {
        Self::spawn(cmd, protocol, None)
    }

    pub fn start_with_sideband(
        cmd: Command,
        protocol: Box<dyn Protocol>,
        sideband: Sideband,
    ) -> Result<Self> {
        Self::spawn(cmd, protocol, Some(sideband))
    }

    fn spawn(
        cmd: Command,
        protocol: Box<dyn Protocol>,
        sideband: Option<Sideband>,
    ) -> Result<Self> {
        let pipes = Pipes::open(cmd)?;
        let (input, inputs) = mpsc::unbounded_channel();
        let (outputs, output) = mpsc::channel(OUTPUT_CAPACITY);
        let task = tokio::spawn(run(pipes, protocol, inputs, outputs, sideband));
        Ok(Self {
            input,
            output,
            task,
        })
    }
}

#[derive(Debug)]
pub struct Pipes {
    child: Child,
    stdin: ChildStdin,
    lines: Lines<BufReader<ChildStdout>>,
    stderr: JoinHandle<String>,
}

impl Pipes {
    pub fn open(mut cmd: Command) -> Result<Self> {
        let mut child = cmd
            .stdin(Stdio::piped())
            .spawn()
            .context("failed to start the agent")?;
        let stdin = child.stdin.take().expect("stdin is piped");
        let stdout = child.stdout.take().expect("stdout is piped");
        let stderr = child.stderr.take().expect("stderr is piped");
        Ok(Self {
            child,
            stdin,
            lines: BufReader::new(stdout).lines(),
            stderr: tokio::spawn(read_tail(stderr)),
        })
    }

    pub async fn send(&mut self, message: &Value) -> io::Result<()> {
        self.stdin
            .write_all(format!("{message}\n").as_bytes())
            .await?;
        self.stdin.flush().await
    }

    pub async fn next(&mut self) -> io::Result<Option<Value>> {
        while let Some(line) = self.lines.next_line().await? {
            if let Ok(message) = serde_json::from_str(&line) {
                return Ok(Some(message));
            }
        }
        Ok(None)
    }

    pub async fn close(self) -> String {
        let Self {
            mut child,
            stdin,
            lines,
            stderr,
        } = self;
        drop(stdin);
        drop(lines);
        let has_exited = has_exited_in_time(&mut child).await || {
            terminate(&child);
            has_exited_in_time(&mut child).await
        };
        if !has_exited {
            let _ = child.kill().await;
        }
        match tokio::time::timeout(CLOSE_TIMEOUT, stderr).await {
            Ok(Ok(tail)) => tail,
            Ok(Err(_)) | Err(_) => String::new(),
        }
    }
}

#[derive(Debug, Clone, Copy)]
enum Phase {
    Working,
    Stopping(Instant),
    Idle(Instant),
}

impl Phase {
    async fn expired(self) {
        match self {
            Self::Working => std::future::pending().await,
            Self::Stopping(at) | Self::Idle(at) => tokio::time::sleep_until(at).await,
        }
    }
}

async fn run(
    mut pipes: Pipes,
    mut protocol: Box<dyn Protocol>,
    mut inputs: mpsc::UnboundedReceiver<Input>,
    outputs: mpsc::Sender<Output>,
    mut sideband: Option<Sideband>,
) {
    let mut effects = protocol.open();
    let mut phase = Phase::Working;
    loop {
        if effects.is_finish() {
            phase = Phase::Idle(Instant::now() + IDLE_TIMEOUT);
            if let Some(turn_done) = sideband.as_ref().and_then(|s| s.turn_done.as_ref()) {
                let model = protocol.model().unwrap_or_default().to_owned();
                let _ = turn_done.send(model);
            }
        }
        if perform(&mut pipes, &outputs, effects).await.is_err() {
            break;
        }
        effects = tokio::select! {
            biased;
            input = inputs.recv() => {
                let Some(input) = input else { break };
                phase = match input {
                    Input::Stop => Phase::Stopping(Instant::now() + STOP_TIMEOUT),
                    Input::Message(_) | Input::Answer(_) => Phase::Working,
                    Input::Peek(_) | Input::StopTask { .. } | Input::Return { .. } => phase,
                };
                accept_input(&mut *protocol, sideband.as_ref(), input)
            }
            output = next_sideband(&mut sideband) => Effects::emit(output),
            message = pipes.next() => {
                let Ok(Some(message)) = message else { break };
                protocol.receive(&message)
            }
            () = phase.expired() => {
                if !matches!(phase, Phase::Idle(_)) || !protocol.is_busy() {
                    break;
                }
                phase = Phase::Idle(Instant::now() + IDLE_TIMEOUT);
                Effects::default()
            }
        };
    }
    inputs.close();
    drop(sideband);
    for message in protocol.close().send {
        if pipes.send(&message).await.is_err() {
            break;
        }
    }
    let error = pipes.close().await;
    if let Phase::Stopping(_) = phase {
        let outcome = Outcome::Stopped;
        let _ = outputs.send(Output::Finished { outcome }).await;
    }
    let _ = outputs.send(Output::Exited { error }).await;
}

fn accept_input(protocol: &mut dyn Protocol, sideband: Option<&Sideband>, input: Input) -> Effects {
    if let Input::Return { id, result } = input {
        if sideband
            .and_then(|s| s.mcp.as_ref())
            .is_some_and(|mcp| mcp.finish_call(&id, result.clone()))
        {
            return Effects::default();
        }
        return protocol.accept(Input::Return { id, result });
    }
    protocol.accept(input)
}

async fn next_sideband(sideband: &mut Option<Sideband>) -> Output {
    let Some(sideband) = sideband.as_mut() else {
        return std::future::pending().await;
    };
    match sideband.outputs.recv().await {
        Some(output) => output,
        None => std::future::pending().await,
    }
}

async fn perform(
    pipes: &mut Pipes,
    outputs: &mpsc::Sender<Output>,
    effects: Effects,
) -> io::Result<()> {
    for message in &effects.send {
        pipes.send(message).await?;
    }
    for output in effects.emit {
        let _ = outputs.send(output).await;
    }
    Ok(())
}

async fn has_exited_in_time(child: &mut Child) -> bool {
    tokio::time::timeout(CLOSE_TIMEOUT, child.wait())
        .await
        .is_ok()
}

#[cfg(unix)]
fn terminate(child: &Child) {
    let pid = child
        .id()
        .and_then(|id| i32::try_from(id).ok())
        .and_then(rustix::process::Pid::from_raw);
    if let Some(pid) = pid {
        let _ = rustix::process::kill_process(pid, rustix::process::Signal::TERM);
    }
}

#[cfg(windows)]
fn terminate(_child: &Child) {}

async fn read_tail(mut stderr: ChildStderr) -> String {
    let mut tail = Vec::new();
    let mut chunk = [0; 1024];
    while let Ok(count @ 1..) = stderr.read(&mut chunk).await {
        tail.extend_from_slice(&chunk[..count]);
        let excess = tail.len().saturating_sub(STDERR_MAX_BYTES);
        tail.drain(..excess);
    }
    String::from_utf8_lossy(&tail).trim().to_owned()
}

#[cfg(unix)]
#[cfg(test)]
mod tests {
    use super::*;

    #[derive(Debug)]
    struct Finished {
        busy_checks_left: std::cell::Cell<u32>,
    }

    impl Protocol for Finished {
        fn open(&mut self) -> Effects {
            Effects::finished(Outcome::Done)
        }

        fn accept(&mut self, _input: Input) -> Effects {
            Effects::default()
        }

        fn receive(&mut self, _message: &Value) -> Effects {
            Effects::default()
        }

        fn close(&mut self) -> Effects {
            Effects::default()
        }

        fn is_busy(&self) -> bool {
            let left = self.busy_checks_left.get();
            self.busy_checks_left.set(left.saturating_sub(1));
            left > 0
        }
    }

    fn shell(script: &str) -> Command {
        let mut cmd = Command::new("sh");
        cmd.args(["-c", script])
            .stdout(Stdio::piped())
            .stderr(Stdio::piped());
        cmd
    }

    async fn idle_time(busy_checks_left: u32) -> Duration {
        let protocol = Finished {
            busy_checks_left: busy_checks_left.into(),
        };
        let started = Instant::now();
        let mut agent = AgentProcess::start(shell("exec cat"), Box::new(protocol)).unwrap();
        while let Some(output) = agent.output.recv().await {
            if matches!(output, Output::Exited { .. }) {
                break;
            }
        }
        started.elapsed()
    }

    #[tokio::test(start_paused = true)]
    async fn an_idle_agent_is_closed_only_after_its_background_work_ends() {
        assert!(idle_time(0).await < IDLE_TIMEOUT * 2);
        assert!(idle_time(2).await >= IDLE_TIMEOUT * 3);
    }

    #[tokio::test(start_paused = true)]
    async fn an_agent_that_ignores_every_request_to_exit_is_killed() {
        let mut pipes =
            Pipes::open(shell("trap '' TERM; echo 1; while :; do sleep 0.05; done")).unwrap();
        assert_eq!(pipes.next().await.unwrap(), Some(Value::from(1)));
        let pid = pipes.child.id().unwrap();
        let pid = rustix::process::Pid::from_raw(i32::try_from(pid).unwrap()).unwrap();
        pipes.close().await;
        assert!(rustix::process::test_kill_process(pid).is_err());
    }
}
