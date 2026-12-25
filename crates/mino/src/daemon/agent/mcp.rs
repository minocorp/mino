use std::collections::HashMap;
use std::io;
use std::net::SocketAddr;
use std::sync::{Arc, Mutex};

use anyhow::{Context, Result};
use serde_json::{Value, json};
use tokio::io::{AsyncBufReadExt, AsyncReadExt, AsyncWriteExt, BufReader};
use tokio::net::{TcpListener, TcpStream};
use tokio::sync::{mpsc, oneshot};
use tokio::task::JoinHandle;
use uuid::Uuid;

use mino_client::VERSION;

use crate::daemon::agent::Output;
use crate::daemon::agent::tools::{NAMESPACE, TOOLS, ToolCall, UNAVAILABLE};

const MAX_HEADER_BYTES: usize = 16_384;
const MAX_BODY_BYTES: usize = 1_048_576;
const MCP_PATH: &str = "/mcp";
const DEFAULT_PROTOCOL_VERSION: &str = "2025-03-26";
const CONVERSATION_META: &str = "antigravity.google/conversation_id";
const ROOT_CONVERSATION_META: &str = "antigravity.google/root_conversation_id";

type Sessions = Arc<Mutex<HashMap<String, Session>>>;

#[derive(Debug)]
pub struct McpServer {
    url: String,
    sessions: Sessions,
    task: JoinHandle<()>,
}

impl McpServer {
    pub async fn start() -> Result<Self> {
        let listener = TcpListener::bind(SocketAddr::from(([127, 0, 0, 1], 0)))
            .await
            .context("failed to bind loopback mcp server")?;
        let port = listener
            .local_addr()
            .context("failed to read loopback mcp address")?
            .port();
        let url = format!("http://127.0.0.1:{port}{MCP_PATH}");
        let sessions = Sessions::default();
        let task = tokio::spawn(accept_loop(listener, Arc::clone(&sessions)));
        Ok(Self {
            url,
            sessions,
            task,
        })
    }

    pub fn register(&self, outputs: mpsc::UnboundedSender<Output>) -> McpSession {
        let token = Uuid::new_v4().to_string();
        let session = Session {
            outputs,
            pending: HashMap::new(),
        };
        self.sessions
            .lock()
            .expect("mcp sessions lock")
            .insert(token.clone(), session);
        McpSession {
            url: self.url.clone(),
            token,
            sessions: Arc::clone(&self.sessions),
        }
    }
}

impl Drop for McpServer {
    fn drop(&mut self) {
        self.task.abort();
    }
}

#[derive(Debug)]
pub struct McpSession {
    url: String,
    token: String,
    sessions: Sessions,
}

impl McpSession {
    #[cfg(test)]
    pub fn url(&self) -> &str {
        &self.url
    }

    #[cfg(test)]
    pub fn token(&self) -> &str {
        &self.token
    }

    pub fn config(&self) -> Value {
        json!({
            "type": "http",
            "name": NAMESPACE,
            "url": self.url,
            "headers": [{
                "name": "Authorization",
                "value": format!("Bearer {}", self.token),
            }],
        })
    }

    pub fn finish_call(&self, id: &Value, result: Result<String, String>) -> bool {
        let Some(key) = id.as_str() else {
            return false;
        };
        let sender = self
            .sessions
            .lock()
            .expect("mcp sessions lock")
            .get_mut(&self.token)
            .and_then(|session| session.pending.remove(key));
        let Some(sender) = sender else {
            return false;
        };
        let _ = sender.send(result);
        true
    }
}

impl Drop for McpSession {
    fn drop(&mut self) {
        self.sessions
            .lock()
            .expect("mcp sessions lock")
            .remove(&self.token);
    }
}

#[derive(Debug)]
struct Session {
    outputs: mpsc::UnboundedSender<Output>,
    pending: HashMap<String, oneshot::Sender<Result<String, String>>>,
}

#[derive(Debug)]
struct HttpRequest {
    method: String,
    path: String,
    auth: Option<String>,
    close: bool,
    body: Vec<u8>,
}

async fn accept_loop(listener: TcpListener, sessions: Sessions) {
    while let Ok((stream, _)) = listener.accept().await {
        let sessions = Arc::clone(&sessions);
        tokio::spawn(async move {
            let _ = serve_connection(stream, sessions).await;
        });
    }
}

async fn serve_connection(stream: TcpStream, sessions: Sessions) -> io::Result<()> {
    let (read, mut write) = stream.into_split();
    let mut reader = BufReader::new(read);
    loop {
        let Some(request) = read_request(&mut reader).await? else {
            return Ok(());
        };
        let close = request.close;
        let response = route(request, &sessions).await;
        write.write_all(&response).await?;
        write.flush().await?;
        if close {
            return Ok(());
        }
    }
}

async fn read_request(
    reader: &mut BufReader<tokio::net::tcp::OwnedReadHalf>,
) -> io::Result<Option<HttpRequest>> {
    let mut head = Vec::new();
    let mut line = String::new();
    let first = reader.read_line(&mut line).await?;
    if first == 0 {
        return Ok(None);
    }
    let mut parts = line.split_whitespace();
    let method = parts.next().unwrap_or_default().to_owned();
    let path = parts.next().unwrap_or_default().to_owned();
    let mut content_length = 0usize;
    let mut is_chunked = false;
    let mut auth = None;
    let mut close = false;
    loop {
        line.clear();
        let read = reader.read_line(&mut line).await?;
        if read == 0 || line == "\r\n" || line == "\n" {
            break;
        }
        head.extend_from_slice(line.as_bytes());
        if head.len() > MAX_HEADER_BYTES {
            return Err(io::Error::new(
                io::ErrorKind::InvalidData,
                "headers too large",
            ));
        }
        if let Some((name, value)) = line.split_once(':') {
            let value = value.trim();
            if name.eq_ignore_ascii_case("content-length") {
                content_length = value.parse().unwrap_or(0);
            } else if name.eq_ignore_ascii_case("transfer-encoding") {
                is_chunked = value
                    .split(',')
                    .any(|part| part.trim().eq_ignore_ascii_case("chunked"));
            } else if name.eq_ignore_ascii_case("authorization") {
                auth = Some(value.to_owned());
            } else if name.eq_ignore_ascii_case("connection") && value.eq_ignore_ascii_case("close")
            {
                close = true;
            }
        }
    }
    let body = if is_chunked {
        read_chunked_body(reader).await?
    } else {
        if content_length > MAX_BODY_BYTES {
            return Err(io::Error::new(io::ErrorKind::InvalidData, "body too large"));
        }
        let mut body = vec![0u8; content_length];
        if content_length > 0 {
            reader.read_exact(&mut body).await?;
        }
        body
    };
    Ok(Some(HttpRequest {
        method,
        path,
        auth,
        close,
        body,
    }))
}

async fn read_chunked_body(
    reader: &mut BufReader<tokio::net::tcp::OwnedReadHalf>,
) -> io::Result<Vec<u8>> {
    let mut body = Vec::new();
    let mut line = String::new();
    loop {
        line.clear();
        if reader.read_line(&mut line).await? == 0 {
            return Err(io::Error::new(
                io::ErrorKind::UnexpectedEof,
                "truncated chunked body",
            ));
        }
        let size_hex = line.trim().split(';').next().unwrap_or_default().trim();
        let size = usize::from_str_radix(size_hex, 16)
            .map_err(|_| io::Error::new(io::ErrorKind::InvalidData, "invalid chunk size"))?;
        if size == 0 {
            discard_trailers(reader).await?;
            return Ok(body);
        }
        let next_len = body
            .len()
            .checked_add(size)
            .ok_or_else(|| io::Error::new(io::ErrorKind::InvalidData, "body too large"))?;
        if next_len > MAX_BODY_BYTES {
            return Err(io::Error::new(io::ErrorKind::InvalidData, "body too large"));
        }
        let start = body.len();
        body.resize(next_len, 0);
        reader.read_exact(&mut body[start..]).await?;
        line.clear();
        if reader.read_line(&mut line).await? == 0 || (line != "\r\n" && line != "\n") {
            return Err(io::Error::new(
                io::ErrorKind::InvalidData,
                "invalid chunk terminator",
            ));
        }
    }
}

async fn discard_trailers(
    reader: &mut BufReader<tokio::net::tcp::OwnedReadHalf>,
) -> io::Result<()> {
    let mut line = String::new();
    let mut trailer_bytes = 0usize;
    loop {
        line.clear();
        let read = reader.read_line(&mut line).await?;
        if read == 0 || line == "\r\n" || line == "\n" {
            return Ok(());
        }
        trailer_bytes = trailer_bytes.saturating_add(read);
        if trailer_bytes > MAX_HEADER_BYTES {
            return Err(io::Error::new(
                io::ErrorKind::InvalidData,
                "trailers too large",
            ));
        }
    }
}

async fn route(request: HttpRequest, sessions: &Sessions) -> Vec<u8> {
    if request.method != "POST" || request.path != MCP_PATH {
        return empty_response("404 Not Found");
    }
    let Some(token) = request
        .auth
        .as_deref()
        .and_then(|header| header.strip_prefix("Bearer "))
    else {
        return empty_response("401 Unauthorized");
    };
    let has_session = sessions
        .lock()
        .expect("mcp sessions lock")
        .contains_key(token);
    if !has_session {
        return empty_response("401 Unauthorized");
    }
    let Ok(message) = serde_json::from_slice::<Value>(&request.body) else {
        return empty_response("400 Bad Request");
    };
    let id = &message["id"];
    if id.is_null() {
        return empty_response("202 Accepted");
    }
    let reply = match message["method"].as_str() {
        Some("initialize") => ok_reply(id, &initialize_result(&message["params"])),
        Some("tools/list") => ok_reply(id, &json!({"tools": mcp_tools()})),
        Some("tools/call") => {
            let result = call_tool(token, &message["params"], sessions).await;
            ok_reply(id, &result)
        }
        _ => json!({
            "jsonrpc": "2.0",
            "id": id,
            "error": {"code": -32601, "message": "method not found"},
        }),
    };
    json_response(&reply)
}

async fn call_tool(token: &str, params: &Value, sessions: &Sessions) -> Value {
    if is_subagent_call(&params["_meta"]) {
        return tool_result(Err(UNAVAILABLE.to_owned()));
    }
    let name = params["name"].as_str().unwrap_or_default();
    let Some(call) = ToolCall::parse(name, &params["arguments"]) else {
        return tool_result(Err(UNAVAILABLE.to_owned()));
    };
    let call_id = format!("mcp-{}", Uuid::new_v4());
    let (tx, rx) = oneshot::channel();
    let outputs = {
        let mut sessions = sessions.lock().expect("mcp sessions lock");
        let Some(session) = sessions.get_mut(token) else {
            return tool_result(Err(UNAVAILABLE.to_owned()));
        };
        session.pending.insert(call_id.clone(), tx);
        session.outputs.clone()
    };
    if outputs
        .send(Output::Called {
            id: Value::String(call_id.clone()),
            call,
        })
        .is_err()
    {
        remove_pending(sessions, token, &call_id);
        return tool_result(Err(UNAVAILABLE.to_owned()));
    }
    let result = rx.await.unwrap_or_else(|_| Err(UNAVAILABLE.to_owned()));
    remove_pending(sessions, token, &call_id);
    tool_result(result)
}

fn remove_pending(sessions: &Sessions, token: &str, call_id: &str) {
    if let Some(session) = sessions.lock().expect("mcp sessions lock").get_mut(token) {
        session.pending.remove(call_id);
    }
}

fn is_subagent_call(meta: &Value) -> bool {
    let Some(conversation) = meta[CONVERSATION_META].as_str() else {
        return false;
    };
    let Some(root) = meta[ROOT_CONVERSATION_META].as_str() else {
        return false;
    };
    conversation != root
}

fn initialize_result(params: &Value) -> Value {
    let version = params["protocolVersion"]
        .as_str()
        .unwrap_or(DEFAULT_PROTOCOL_VERSION);
    json!({
        "protocolVersion": version,
        "capabilities": {"tools": {}},
        "serverInfo": {"name": NAMESPACE, "version": VERSION},
    })
}

fn mcp_tools() -> Vec<Value> {
    TOOLS
        .iter()
        .map(|tool| {
            json!({
                "name": tool.name,
                "description": tool.description,
                "inputSchema": (tool.input_schema)(),
                "_meta": {"antigravity/alwaysLoad": true},
            })
        })
        .collect()
}

fn tool_result(result: Result<String, String>) -> Value {
    let is_error = result.is_err();
    let text = result.unwrap_or_else(|reason| reason);
    json!({
        "content": [{"type": "text", "text": text}],
        "isError": is_error,
    })
}

fn ok_reply(id: &Value, result: &Value) -> Value {
    json!({"jsonrpc": "2.0", "id": id, "result": result})
}

fn json_response(value: &Value) -> Vec<u8> {
    let body = value.to_string();
    format!(
        "HTTP/1.1 200 OK\r\nContent-Type: application/json\r\nContent-Length: {}\r\n\r\n{body}",
        body.len()
    )
    .into_bytes()
}

fn empty_response(status: &str) -> Vec<u8> {
    format!("HTTP/1.1 {status}\r\nContent-Length: 0\r\n\r\n").into_bytes()
}

#[cfg(test)]
mod tests {
    use super::*;

    async fn post(url: &str, token: &str, body: &Value) -> (u16, String) {
        let addr = url
            .strip_prefix("http://")
            .unwrap()
            .strip_suffix(MCP_PATH)
            .unwrap();
        let mut stream = TcpStream::connect(addr).await.unwrap();
        let payload = body.to_string();
        let request = format!(
            "POST {MCP_PATH} HTTP/1.1\r\nHost: {addr}\r\nAuthorization: Bearer {token}\r\nContent-Type: application/json\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{payload}",
            payload.len()
        );
        stream.write_all(request.as_bytes()).await.unwrap();
        let mut raw = String::new();
        stream.read_to_string(&mut raw).await.unwrap();
        let (head, body) = raw.split_once("\r\n\r\n").unwrap();
        let status = head
            .lines()
            .next()
            .unwrap()
            .split_whitespace()
            .nth(1)
            .unwrap()
            .parse()
            .unwrap();
        (status, body.to_owned())
    }

    #[tokio::test]
    async fn unauthorized_requests_are_rejected() {
        let server = McpServer::start().await.unwrap();
        let (tx, _rx) = mpsc::unbounded_channel();
        let session = server.register(tx);
        let (status, _) = post(
            session.url(),
            "wrong",
            &json!({"id": 1, "method": "tools/list"}),
        )
        .await;
        assert_eq!(status, 401);
    }

    #[tokio::test]
    async fn tools_list_advertises_mino_tools_with_always_load() {
        let server = McpServer::start().await.unwrap();
        let (tx, _rx) = mpsc::unbounded_channel();
        let session = server.register(tx);
        let (status, body) = post(
            session.url(),
            session.token(),
            &json!({"jsonrpc": "2.0", "id": 2, "method": "tools/list", "params": {}}),
        )
        .await;
        assert_eq!(status, 200);
        let reply: Value = serde_json::from_str(&body).unwrap();
        let tools = reply["result"]["tools"].as_array().unwrap();
        assert_eq!(tools.len(), TOOLS.len());
        assert_eq!(tools[0]["name"], "show_images");
        assert_eq!(tools[0]["_meta"]["antigravity/alwaysLoad"], true);
    }

    #[tokio::test]
    async fn tool_call_round_trips_through_output_and_finish_call() {
        let server = McpServer::start().await.unwrap();
        let (tx, mut rx) = mpsc::unbounded_channel();
        let session = Arc::new(server.register(tx));
        let url = session.url().to_owned();
        let token = session.token().to_owned();
        let caller = tokio::spawn(async move {
            post(
                &url,
                &token,
                &json!({
                    "jsonrpc": "2.0",
                    "id": 4,
                    "method": "tools/call",
                    "params": {
                        "name": "suggest_archive",
                        "arguments": {},
                        "_meta": {
                            CONVERSATION_META: "c1",
                            ROOT_CONVERSATION_META: "c1",
                        },
                    },
                }),
            )
            .await
        });
        let Output::Called { id, call } = rx.recv().await.unwrap() else {
            panic!("expected tool call");
        };
        assert_eq!(call, ToolCall::SuggestArchive {});
        assert!(session.finish_call(&id, Ok("suggested".into())));
        let (status, body) = caller.await.unwrap();
        assert_eq!(status, 200);
        let reply: Value = serde_json::from_str(&body).unwrap();
        assert_eq!(reply["result"]["isError"], false);
        assert_eq!(reply["result"]["content"][0]["text"], "suggested");
    }

    #[tokio::test]
    async fn subagents_cannot_call_mino_tools_over_mcp() {
        let server = McpServer::start().await.unwrap();
        let (tx, mut rx) = mpsc::unbounded_channel();
        let session = server.register(tx);
        let (status, body) = post(
            session.url(),
            session.token(),
            &json!({
                "jsonrpc": "2.0",
                "id": 5,
                "method": "tools/call",
                "params": {
                    "name": "suggest_archive",
                    "arguments": {},
                    "_meta": {
                        CONVERSATION_META: "child",
                        ROOT_CONVERSATION_META: "root",
                    },
                },
            }),
        )
        .await;
        assert_eq!(status, 200);
        let reply: Value = serde_json::from_str(&body).unwrap();
        assert_eq!(reply["result"]["isError"], true);
        assert!(rx.try_recv().is_err());
    }

    #[tokio::test]
    async fn chunked_requests_are_decoded_and_bounded() {
        let server = McpServer::start().await.unwrap();
        let (tx, _rx) = mpsc::unbounded_channel();
        let session = server.register(tx);
        let addr = session
            .url()
            .strip_prefix("http://")
            .unwrap()
            .strip_suffix(MCP_PATH)
            .unwrap();
        let payload =
            json!({"jsonrpc": "2.0", "id": 6, "method": "tools/list", "params": {}}).to_string();
        let (first, second) = payload.split_at(payload.len() / 2);
        let mut stream = TcpStream::connect(addr).await.unwrap();
        let request = format!(
            "POST {MCP_PATH} HTTP/1.1\r\nHost: {addr}\r\nAuthorization: Bearer {}\r\nTransfer-Encoding: chunked\r\nConnection: close\r\n\r\n{:x};ext=1\r\n{first}\r\n{:x}\r\n{second}\r\n0\r\n\r\n",
            session.token(),
            first.len(),
            second.len(),
        );
        stream.write_all(request.as_bytes()).await.unwrap();
        let mut raw = String::new();
        stream.read_to_string(&mut raw).await.unwrap();
        let (head, body) = raw.split_once("\r\n\r\n").unwrap();
        assert!(head.starts_with("HTTP/1.1 200 OK"));
        let reply: Value = serde_json::from_str(body).unwrap();
        assert_eq!(reply["id"], 6);
        assert_eq!(
            reply["result"]["tools"].as_array().unwrap().len(),
            TOOLS.len()
        );

        let mut oversized = TcpStream::connect(addr).await.unwrap();
        let bad = format!(
            "POST {MCP_PATH} HTTP/1.1\r\nHost: {addr}\r\nAuthorization: Bearer {}\r\nTransfer-Encoding: chunked\r\nConnection: close\r\n\r\n{:x}\r\n",
            session.token(),
            MAX_BODY_BYTES + 1,
        );
        oversized.write_all(bad.as_bytes()).await.unwrap();
        let mut reply = String::new();
        oversized.read_to_string(&mut reply).await.unwrap();
        assert_eq!(reply, "");
    }
}
