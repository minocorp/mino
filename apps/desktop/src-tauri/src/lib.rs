use std::collections::HashMap;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Mutex, MutexGuard, PoisonError};

use serde::Serialize;
use tauri::ipc::Channel;
use tauri::{AppHandle, Manager, State};
use tokio::io::{BufReader, ReadHalf};
use tokio::sync::mpsc;
use tokio::task::JoinHandle;

use mino_client::{Endpoint, Frame, Paths, Stream, read_frame, write_lines};
use mino_proto::MAX_LINE_BYTES;

const OUTGOING_CAPACITY: usize = 64;

pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .manage(Links::default())
        .invoke_handler(tauri::generate_handler![link_open, link_send, link_close])
        .run(tauri::generate_context!())
        .expect("error while running the mino desktop app");
}

#[derive(Debug, Default)]
struct Links {
    next_id: AtomicU64,
    open: Mutex<HashMap<u64, Link>>,
}

#[derive(Debug)]
struct Link {
    sender: mpsc::Sender<String>,
    reader: JoinHandle<()>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(tag = "kind", rename_all = "lowercase")]
enum LinkMessage {
    Line { line: String },
    Closed { reason: String },
}

impl Links {
    fn open(&self) -> MutexGuard<'_, HashMap<u64, Link>> {
        self.open.lock().unwrap_or_else(PoisonError::into_inner)
    }
}

#[tauri::command]
async fn link_open(
    app: AppHandle,
    state: State<'_, Links>,
    endpoint: String,
    channel: Channel<LinkMessage>,
) -> Result<u64, String> {
    let endpoint: Endpoint = endpoint.parse().map_err(|err| format!("{err}"))?;
    let paths = Paths::resolve().map_err(|err| err.to_string())?;
    let stream = endpoint
        .connect(&paths)
        .await
        .map_err(|err| err.to_string())?;
    let (reader, writer) = tokio::io::split(stream);
    let (sender, outgoing) = mpsc::channel(OUTGOING_CAPACITY);
    tokio::spawn(async move {
        let _ = write_lines(writer, outgoing).await;
    });
    let id = state.next_id.fetch_add(1, Ordering::Relaxed);
    let mut open = state.open();
    let reader = tokio::spawn(forward_lines(app, id, reader, channel));
    open.insert(id, Link { sender, reader });
    Ok(id)
}

#[tauri::command]
async fn link_send(state: State<'_, Links>, id: u64, line: String) -> Result<(), String> {
    if line.contains('\n') {
        return Err("line must not contain a newline".into());
    }
    let sender = state
        .open()
        .get(&id)
        .map(|link| link.sender.clone())
        .ok_or_else(|| "link is closed".to_owned())?;
    sender
        .send(line)
        .await
        .map_err(|_| "link is closed".to_owned())
}

#[tauri::command]
#[expect(
    clippy::needless_pass_by_value,
    reason = "tauri hands managed state to commands by value"
)]
fn link_close(state: State<'_, Links>, id: u64) {
    if let Some(link) = state.open().remove(&id) {
        link.reader.abort();
    }
}

async fn forward_lines(
    app: AppHandle,
    id: u64,
    reader: ReadHalf<Stream>,
    channel: Channel<LinkMessage>,
) {
    let reason = forward(reader, &channel).await;
    app.state::<Links>().open().remove(&id);
    let _ = channel.send(LinkMessage::Closed { reason });
}

async fn forward(reader: ReadHalf<Stream>, channel: &Channel<LinkMessage>) -> String {
    let mut reader = BufReader::new(reader);
    loop {
        let line = match read_frame(&mut reader, MAX_LINE_BYTES).await {
            Ok(Frame::Line(line)) => line,
            Ok(Frame::TooLong) => return "line too long".into(),
            Ok(Frame::End) => return "closed".into(),
            Err(err) => return err.to_string(),
        };
        let Ok(line) = String::from_utf8(line) else {
            return "daemon sent invalid utf-8".into();
        };
        if channel.send(LinkMessage::Line { line }).is_err() {
            return "webview is gone".into();
        }
    }
}
