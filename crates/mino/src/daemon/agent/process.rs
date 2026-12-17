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

use crate::daemon::agent::{Input, Output};

const OUTPUT_CAPACITY: usize = 256;
const STDERR_MAX_BYTES: usize = 2_000;
const CLOSE_TIMEOUT: Duration = Duration::from_secs(3);
const STOP_TIMEOUT: Duration = Duration::from_secs(8);
const IDLE_TIMEOUT: Duration = Duration::from_mins(30);

pub trait Protocol: fmt::Debug + Send {
    fn open(&mut self) -> Effects;
    fn accept(&mut self, input: Input) -> Effects;
    fn receive(&mut self, message: &Value) -> Effects;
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
        Self {
            send: Vec::new(),
            emit: vec![output],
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
pub struct AgentProcess {
    pub input: mpsc::UnboundedSender<Input>,
    pub output: mpsc::Receiver<Output>,
    pub task: JoinHandle<()>,
}

impl AgentProcess {
    pub fn start(cmd: Command, protocol: Box<dyn Protocol>) -> Result<Self> {
        let pipes = Pipes::open(cmd)?;
        let (input, inputs) = mpsc::unbounded_channel();
        let (outputs, output) = mpsc::channel(OUTPUT_CAPACITY);
        let task = tokio::spawn(run(pipes, protocol, inputs, outputs));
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
        if tokio::time::timeout(CLOSE_TIMEOUT, child.wait())
            .await
            .is_err()
        {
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
) {
    let mut effects = protocol.open();
    let mut phase = Phase::Working;
    loop {
        if effects.is_finish() {
            phase = Phase::Idle(Instant::now() + IDLE_TIMEOUT);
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
                };
                protocol.accept(input)
            }
            message = pipes.next() => {
                let Ok(Some(message)) = message else { break };
                protocol.receive(&message)
            }
            () = phase.expired() => break,
        };
    }
    inputs.close();
    let error = pipes.close().await;
    if let Phase::Stopping(_) = phase {
        let outcome = Outcome::Stopped;
        let _ = outputs.send(Output::Finished { outcome }).await;
    }
    let _ = outputs.send(Output::Exited { error }).await;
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
