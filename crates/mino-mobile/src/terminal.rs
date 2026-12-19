use std::sync::Arc;
use std::time::Duration;

use base64::Engine;
use base64::engine::general_purpose::STANDARD;
use serde_json::Value;
use tokio::runtime::Handle;
use tokio::sync::mpsc;
use tokio::task::JoinHandle;
use tokio::time::{Instant, sleep_until};

use mino_client::{Link, Subscription};
use mino_proto::{
    Terminal, TerminalEvent, TerminalParams, TerminalSize, TerminalsClose, TerminalsList,
    TerminalsListParams, TerminalsOpen, TerminalsOpenParams, TerminalsResize,
    TerminalsResizeParams, TerminalsWrite, TerminalsWriteParams, Topic,
};

use crate::engine::Core;
use crate::error::CoreError;

const FRAME: Duration = Duration::from_millis(16);
const INPUT_BATCH: usize = 64;

#[uniffi::export(with_foreign)]
pub trait TerminalListener: Send + Sync {
    fn on_snapshot(&self, data: Vec<u8>);
    fn on_output(&self, data: Vec<u8>);
    fn on_exit(&self);
    fn on_failure(&self, failure: CoreError);
}

#[derive(Debug, uniffi::Object)]
pub struct TerminalLink {
    input: mpsc::UnboundedSender<Input>,
    output: JoinHandle<()>,
    sender: JoinHandle<()>,
}

#[derive(Debug, Clone, PartialEq, Eq)]
enum Input {
    Write(Vec<u8>),
    Resize(TerminalSize),
}

#[derive(Debug, Clone, PartialEq, Eq)]
enum Screen {
    Snapshot(Vec<u8>),
    Output(Vec<u8>),
    Exited,
}

#[uniffi::export]
impl Core {
    pub async fn terminals(
        &self,
        host: String,
        session: String,
    ) -> Result<Vec<Terminal>, CoreError> {
        let params = TerminalsListParams { session };
        self.request::<TerminalsList>(&host, params).await
    }

    pub async fn open_terminal(
        &self,
        host: String,
        session: String,
        cols: u16,
        rows: u16,
    ) -> Result<Terminal, CoreError> {
        let params = TerminalsOpenParams {
            session,
            size: TerminalSize { cols, rows },
        };
        self.request::<TerminalsOpen>(&host, params).await
    }

    pub async fn close_terminal(&self, host: String, id: String) -> Result<(), CoreError> {
        self.request::<TerminalsClose>(&host, TerminalParams { id })
            .await
    }

    pub fn attach_terminal(
        &self,
        host: &str,
        id: String,
        listener: Arc<dyn TerminalListener>,
    ) -> Result<Arc<TerminalLink>, CoreError> {
        let link = self.link(host)?;
        let attached = TerminalLink::open(link, self.handle(), id, listener);
        Ok(Arc::new(attached))
    }
}

impl TerminalLink {
    fn open(
        link: Arc<Link>,
        runtime: &Handle,
        id: String,
        listener: Arc<dyn TerminalListener>,
    ) -> Self {
        let screen = link.subscribe(Topic::Terminal(id.clone()));
        let (input, inputs) = mpsc::unbounded_channel();
        let output = runtime.spawn(follow(screen, Arc::clone(&listener)));
        let sender = runtime.spawn(send(link, id, inputs, listener));
        Self {
            input,
            output,
            sender,
        }
    }
}

#[uniffi::export]
impl TerminalLink {
    pub fn write(&self, data: Vec<u8>) {
        let _ = self.input.send(Input::Write(data));
    }

    pub fn resize(&self, cols: u16, rows: u16) {
        let _ = self.input.send(Input::Resize(TerminalSize { cols, rows }));
    }

    pub fn close(&self) {
        self.output.abort();
        self.sender.abort();
    }
}

impl Drop for TerminalLink {
    fn drop(&mut self) {
        self.close();
    }
}

async fn follow(mut screen: Subscription, listener: Arc<dyn TerminalListener>) {
    let mut pending = Vec::new();
    let mut shown = Instant::now();
    loop {
        tokio::select! {
            item = screen.recv() => match item {
                None => return,
                Some(Err(_)) => {
                    listener.on_exit();
                    return;
                }
                Some(Ok(value)) => match decoded(value) {
                    Some(Screen::Snapshot(data)) => {
                        pending.clear();
                        listener.on_snapshot(data);
                        shown = Instant::now();
                    }
                    Some(Screen::Output(data)) => pending.extend(data),
                    Some(Screen::Exited) => {
                        if !pending.is_empty() {
                            listener.on_output(pending);
                        }
                        listener.on_exit();
                        return;
                    }
                    None => {}
                },
            },
            () = sleep_until(shown + FRAME), if !pending.is_empty() => {
                listener.on_output(std::mem::take(&mut pending));
                shown = Instant::now();
            }
        }
    }
}

async fn send(
    link: Arc<Link>,
    id: String,
    mut inputs: mpsc::UnboundedReceiver<Input>,
    listener: Arc<dyn TerminalListener>,
) {
    let mut batch = Vec::new();
    while inputs.recv_many(&mut batch, INPUT_BATCH).await > 0 {
        for input in coalesced(batch.drain(..)) {
            if let Err(err) = deliver(&link, &id, input).await {
                listener.on_failure(err.into());
            }
        }
    }
}

async fn deliver(link: &Link, id: &str, input: Input) -> Result<(), mino_client::Error> {
    match input {
        Input::Write(data) => {
            let params = TerminalsWriteParams {
                id: id.to_owned(),
                data: String::from_utf8_lossy(&data).into_owned(),
            };
            link.request::<TerminalsWrite>(&params).await
        }
        Input::Resize(size) => {
            let params = TerminalsResizeParams {
                id: id.to_owned(),
                size,
            };
            link.request::<TerminalsResize>(&params).await
        }
    }
}

fn coalesced(inputs: impl IntoIterator<Item = Input>) -> Vec<Input> {
    let mut merged: Vec<Input> = Vec::new();
    for input in inputs {
        match (merged.last_mut(), input) {
            (Some(Input::Write(known)), Input::Write(data)) => known.extend(data),
            (Some(Input::Resize(known)), Input::Resize(size)) => *known = size,
            (_, input) => merged.push(input),
        }
    }
    merged
}

fn decoded(value: Value) -> Option<Screen> {
    let screen = match serde_json::from_value::<TerminalEvent>(value).ok()? {
        TerminalEvent::Snapshot { data } => Screen::Snapshot(STANDARD.decode(data).ok()?),
        TerminalEvent::Output { data } => Screen::Output(STANDARD.decode(data).ok()?),
        TerminalEvent::Exited => Screen::Exited,
    };
    Some(screen)
}

#[cfg(test)]
mod tests {
    use serde_json::json;

    use super::*;

    fn size(cols: u16, rows: u16) -> TerminalSize {
        TerminalSize { cols, rows }
    }

    #[test]
    fn adjacent_writes_merge_into_one() {
        let inputs = vec![
            Input::Write(b"ls".to_vec()),
            Input::Write(b" -la".to_vec()),
            Input::Write(b"\r".to_vec()),
        ];
        assert_eq!(coalesced(inputs), vec![Input::Write(b"ls -la\r".to_vec())]);
    }

    #[test]
    fn only_the_last_of_adjacent_resizes_is_sent() {
        let inputs = vec![
            Input::Resize(size(80, 24)),
            Input::Resize(size(100, 30)),
            Input::Resize(size(120, 40)),
        ];
        assert_eq!(coalesced(inputs), vec![Input::Resize(size(120, 40))]);
    }

    #[test]
    fn writes_and_resizes_keep_their_order() {
        let inputs = vec![
            Input::Write(b"a".to_vec()),
            Input::Resize(size(80, 24)),
            Input::Write(b"b".to_vec()),
            Input::Write(b"c".to_vec()),
        ];
        assert_eq!(
            coalesced(inputs),
            vec![
                Input::Write(b"a".to_vec()),
                Input::Resize(size(80, 24)),
                Input::Write(b"bc".to_vec()),
            ]
        );
    }

    #[test]
    fn output_decodes_to_its_bytes() {
        let value = json!({ "kind": "output", "data": STANDARD.encode("héllo\u{1b}[0m") });
        assert_eq!(
            decoded(value),
            Some(Screen::Output("héllo\u{1b}[0m".as_bytes().to_vec()))
        );
    }

    #[test]
    fn snapshot_decodes_to_its_bytes() {
        let value = json!({ "kind": "snapshot", "data": STANDARD.encode([0xff, 0x00]) });
        assert_eq!(decoded(value), Some(Screen::Snapshot(vec![0xff, 0x00])));
    }

    #[test]
    fn exited_decodes_without_bytes() {
        assert_eq!(decoded(json!({ "kind": "exited" })), Some(Screen::Exited));
    }

    #[test]
    fn output_that_is_not_base64_is_skipped() {
        assert_eq!(decoded(json!({ "kind": "output", "data": "%%%" })), None);
    }

    #[test]
    fn unknown_events_are_skipped() {
        assert_eq!(decoded(json!({ "kind": "resized" })), None);
    }
}
