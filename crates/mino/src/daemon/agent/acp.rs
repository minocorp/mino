mod diff;
mod elicitation;
mod meter;
mod steps;
mod subagents;

use std::collections::{HashMap, VecDeque};
use std::fmt;
use std::path::PathBuf;
use std::time::Duration;

use anyhow::{Context, Result, bail};
use serde_json::{Value, json};
use tokio::process::Command;

use mino_client::VERSION;
use mino_proto::{Model, Outcome, SlashCommand};

use crate::daemon::agent::acp::elicitation::{Elicitations, decline_response};
use crate::daemon::agent::acp::meter::Meter;
use crate::daemon::agent::acp::steps::Steps;
use crate::daemon::agent::acp::subagents::Subagents;
use crate::daemon::agent::process::{Effects, Pipes, Protocol};
use crate::daemon::agent::{
    Answer, Catalog, Input, Launch, Message, Output, Resume, answer_text, items, text,
    text_with_files,
};

const PROTOCOL_VERSION: u64 = 1;
const AUTH_REQUIRED: i64 = -32000;
const COMMANDS_WAIT: Duration = Duration::from_millis(500);
const EFFORT_ORDER: [&str; 5] = ["low", "medium", "high", "xhigh", "max"];

pub trait Vendor: fmt::Debug + Send + Sync {
    fn name(&self) -> &'static str;
    fn auth_hint(&self) -> &'static str;
    fn fork_meta(&self, message_id: &str) -> Value;
    fn session_meta(&self, has_mcp: bool) -> Option<Value>;
    fn is_suppressed_tool(&self, name: &str) -> bool;
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ActiveText {
    pub item: String,
    pub text: String,
}

impl ActiveText {
    pub fn into_said(self) -> Output {
        Output::Said {
            item: self.item,
            text: self.text,
        }
    }
}

pub fn append_chunk(
    active: &mut Option<ActiveText>,
    fallback: &mut u64,
    prefix: &str,
    update: &Value,
    outputs: &mut Vec<Output>,
) {
    let text = update["content"]["text"].as_str().unwrap_or_default();
    if text.is_empty() {
        return;
    }
    let message_id = update["messageId"].as_str().filter(|id| !id.is_empty());
    if let Some(id) = message_id
        && active.as_ref().is_some_and(|current| current.item != id)
        && let Some(said) = flush_text(active, fallback)
    {
        outputs.push(said);
    }
    let current = active.get_or_insert_with(|| ActiveText {
        item: message_id.map_or_else(|| format!("{prefix}-{fallback}"), str::to_owned),
        text: String::new(),
    });
    current.text.push_str(text);
    outputs.push(Output::Wrote {
        item: current.item.clone(),
        text: text.to_owned(),
    });
}

pub fn flush_text(active: &mut Option<ActiveText>, fallback: &mut u64) -> Option<Output> {
    let current = active.take()?;
    *fallback += 1;
    Some(current.into_said())
}

#[derive(Debug)]
pub struct CatalogProbe {
    pub catalog: Catalog,
    pub temp_session: Option<String>,
}

pub async fn probe_catalog(
    cmd: Command,
    folder: &PathBuf,
    vendor: &dyn Vendor,
) -> Result<CatalogProbe> {
    let mut pipes = Pipes::open(cmd)?;
    let mut commands = Vec::new();
    let init = call_with_commands(
        &mut pipes,
        1,
        "initialize",
        &initialize_params(),
        vendor,
        &mut commands,
    )
    .await?;
    let has_options = init["agentCapabilities"]["sessionCapabilities"]["options"].is_object();
    if has_options
        && let Ok(options) = call_with_commands(
            &mut pipes,
            2,
            "session/options",
            &json!({"cwd": folder}),
            vendor,
            &mut commands,
        )
        .await
    {
        let from_response = commands_from_response(&options);
        let commands = if from_response.is_empty() {
            commands
        } else {
            from_response
        };
        let catalog = parse_catalog(&options, commands);
        pipes.close().await;
        return Ok(CatalogProbe {
            catalog,
            temp_session: None,
        });
    }
    let opened = call_with_commands(
        &mut pipes,
        2,
        "session/new",
        &json!({"cwd": folder, "mcpServers": []}),
        vendor,
        &mut commands,
    )
    .await?;
    let temp_session = opened["sessionId"].as_str().map(str::to_owned);
    if commands.is_empty() {
        commands = commands_from_response(&opened);
    }
    if commands.is_empty() {
        commands = collect_commands(&mut pipes).await;
    }
    if let Some(session_id) = &temp_session {
        let _ = call_with_commands(
            &mut pipes,
            3,
            "session/close",
            &json!({"sessionId": session_id}),
            vendor,
            &mut commands,
        )
        .await;
    }
    pipes.close().await;
    Ok(CatalogProbe {
        catalog: parse_catalog(&opened, commands),
        temp_session,
    })
}

#[derive(Debug)]
pub struct Acp {
    vendor: Box<dyn Vendor>,
    folder: PathBuf,
    model: String,
    effort: Option<String>,
    resume: Option<Resume>,
    mcp_server: Option<Value>,
    session_id: Option<String>,
    current_model: Option<String>,
    current_effort: Option<String>,
    has_thought_option: bool,
    is_ready: bool,
    is_stopping: bool,
    in_flight_prompts: usize,
    pending_finish: Option<Outcome>,
    pending_error: Option<String>,
    requests: HashMap<u64, Sent>,
    next_request: u64,
    waiting: Vec<Message>,
    unread: VecDeque<u64>,
    last_anchor: Option<String>,
    active_text: Option<ActiveText>,
    fallback_message: u64,
    steps: Steps,
    elicitations: Elicitations,
    meter: Meter,
    subagents: Subagents,
}

#[derive(Debug, Clone)]
enum ConfigOption {
    Model {
        requested: String,
        previous: Option<String>,
    },
    Effort {
        requested: String,
        previous: Option<String>,
    },
}

#[derive(Debug, Clone)]
enum Sent {
    Initialize,
    Open,
    Configure(ConfigOption),
    Prompt,
}

impl Acp {
    pub fn new(launch: &Launch, vendor: Box<dyn Vendor>, mcp_server: Option<Value>) -> Self {
        Self {
            vendor,
            folder: launch.folder.clone(),
            model: launch.choice.model.clone(),
            effort: launch.choice.effort.clone(),
            resume: launch.resume.clone(),
            mcp_server,
            session_id: None,
            current_model: None,
            current_effort: None,
            has_thought_option: false,
            is_ready: false,
            is_stopping: false,
            in_flight_prompts: 0,
            pending_finish: None,
            pending_error: None,
            requests: HashMap::new(),
            next_request: 1,
            waiting: Vec::new(),
            unread: VecDeque::new(),
            last_anchor: None,
            active_text: None,
            fallback_message: 0,
            steps: Steps::default(),
            elicitations: Elicitations::default(),
            meter: Meter::default(),
            subagents: Subagents::default(),
        }
    }

    fn request(&mut self, sent: Sent, method: &str, params: &Value) -> Effects {
        let id = self.next_request;
        self.next_request += 1;
        self.requests.insert(id, sent);
        Effects::send(rpc_request(id, method, params))
    }

    fn open_session(&mut self, caps: &Value) -> Effects {
        let supports_http_mcp = caps["mcpCapabilities"]["http"] == true;
        let mcp_servers = if supports_http_mcp {
            self.mcp_server.clone().into_iter().collect::<Vec<Value>>()
        } else {
            Vec::new()
        };
        let has_mcp = !mcp_servers.is_empty();
        let mut params = json!({
            "cwd": self.folder,
            "mcpServers": mcp_servers,
        });
        let method = match self.resume.take() {
            Some(Resume {
                id,
                rewind: Some(message_id),
            }) => {
                params["sessionId"] = id.into();
                let mut meta = self.vendor.fork_meta(&message_id);
                if let Some(extra) = self.vendor.session_meta(has_mcp) {
                    merge_objects(&mut meta, &extra);
                }
                params["_meta"] = meta;
                "session/fork"
            }
            Some(Resume { id, rewind: None }) => {
                params["sessionId"] = id.into();
                if let Some(meta) = self.vendor.session_meta(has_mcp) {
                    params["_meta"] = meta;
                }
                "session/resume"
            }
            None => {
                if let Some(meta) = self.vendor.session_meta(has_mcp) {
                    params["_meta"] = meta;
                }
                "session/new"
            }
        };
        self.request(Sent::Open, method, &params)
    }

    fn opened(&mut self, result: &Value) -> Effects {
        let id = result["sessionId"].as_str().unwrap_or_default().to_owned();
        self.session_id = Some(id.clone());
        self.read_config_options(&result["configOptions"]);
        self.is_ready = true;
        let started = Effects::emit(Output::Started { id });
        if self.is_stopping {
            self.is_stopping = false;
            return started.and(Effects::finished(Outcome::Stopped));
        }
        let synced = self.sync_choice(&self.model.clone(), self.effort.clone());
        started.and(synced).and(self.flush_waiting())
    }

    fn read_config_options(&mut self, options: &Value) {
        let Some(list) = options.as_array() else {
            return;
        };
        let mut has_thought = false;
        for option in list {
            match option["id"].as_str() {
                Some("model") => {
                    self.current_model = option["currentValue"].as_str().map(str::to_owned);
                }
                Some("thought_level") => {
                    has_thought = true;
                    self.current_effort = option["currentValue"].as_str().map(str::to_owned);
                }
                _ => {}
            }
        }
        self.has_thought_option = has_thought;
        if !has_thought {
            self.current_effort = None;
        }
    }

    fn sync_choice(&mut self, model: &str, effort: Option<String>) -> Effects {
        let Some(session_id) = self.session_id.clone() else {
            return Effects::default();
        };
        let mut effects = Effects::default();
        if !model.is_empty() && self.current_model.as_deref() != Some(model) {
            let previous = self.current_model.replace(model.to_owned());
            effects = effects.and(self.request(
                Sent::Configure(ConfigOption::Model {
                    requested: model.to_owned(),
                    previous,
                }),
                "session/set_config_option",
                &json!({"sessionId": session_id, "configId": "model", "value": model}),
            ));
        }
        if let Some(effort) = effort
            && self.has_thought_option
            && self.current_effort.as_deref() != Some(effort.as_str())
        {
            let previous = self.current_effort.replace(effort.clone());
            effects = effects.and(self.request(
                Sent::Configure(ConfigOption::Effort {
                    requested: effort.clone(),
                    previous,
                }),
                "session/set_config_option",
                &json!({"sessionId": session_id, "configId": "thought_level", "value": effort}),
            ));
        }
        effects
    }

    fn flush_waiting(&mut self) -> Effects {
        if !self.is_ready || self.waiting.is_empty() {
            return Effects::default();
        }
        let queued = std::mem::take(&mut self.waiting);
        queued
            .into_iter()
            .map(|message| self.send_message(message))
            .collect()
    }

    fn accept_message(&mut self, message: Message) -> Effects {
        if self.is_ready {
            self.send_message(message)
        } else {
            self.waiting.push(message);
            Effects::default()
        }
    }

    fn send_message(&mut self, message: Message) -> Effects {
        let Some(session_id) = self.session_id.clone() else {
            self.waiting.push(message);
            return Effects::default();
        };
        self.is_stopping = false;
        self.pending_finish = None;
        self.model.clone_from(&message.model);
        self.effort.clone_from(&message.effort);
        let mut effects = self.sync_choice(&message.model, message.effort.clone());
        let prompt = prompt_blocks(&message);
        self.in_flight_prompts += 1;
        effects = effects.and(self.request(
            Sent::Prompt,
            "session/prompt",
            &json!({"sessionId": session_id, "prompt": prompt}),
        ));
        if self.in_flight_prompts == 1 {
            effects.and(Effects::emit(Output::Read {
                message: message.id,
            }))
        } else {
            self.unread.push_back(message.id);
            effects
        }
    }

    fn answer(&mut self, answer: &Answer) -> Effects {
        if let Some(response) = self.elicitations.answer(answer) {
            return Effects::send(response);
        }
        self.accept_message(Message {
            id: answer.id,
            text: answer_text(answer),
            files: Vec::new(),
            model: self.model.clone(),
            effort: self.effort.clone(),
        })
    }

    fn stop(&mut self) -> Effects {
        self.waiting.clear();
        self.unread.clear();
        let mut send = self.elicitations.cancel_all();
        if let Some(session_id) = &self.session_id {
            send.push(cancel_notification(session_id));
        }
        for child_id in self.subagents.active_ids() {
            send.push(cancel_notification(&child_id));
        }
        self.is_stopping = true;
        if self.in_flight_prompts > 0 || !self.is_ready {
            return Effects {
                send,
                emit: Vec::new(),
            };
        }
        let emit = self.finish_turn(Outcome::Stopped);
        Effects { send, emit }
    }

    fn finish_turn(&mut self, outcome: Outcome) -> Vec<Output> {
        let mut emit = Vec::new();
        if let Some(said) = self.flush_active_text() {
            emit.push(said);
        }
        if let Some(cleared) = self.meter.clear_delay() {
            emit.push(cleared);
        }
        if self.subagents.is_busy() {
            self.pending_finish = Some(outcome);
        } else {
            self.is_stopping = false;
            self.pending_finish = None;
            self.pending_error = None;
            emit.push(Output::Finished { outcome });
        }
        emit
    }

    fn flush_active_text(&mut self) -> Option<Output> {
        flush_text(&mut self.active_text, &mut self.fallback_message)
    }

    fn response(&mut self, message: &Value) -> Effects {
        let Some(id) = message["id"].as_u64() else {
            return Effects::default();
        };
        let Some(sent) = self.requests.remove(&id) else {
            return Effects::default();
        };
        if let Some(error) = message["error"].as_object() {
            return self.failed(sent, error);
        }
        let result = &message["result"];
        match sent {
            Sent::Initialize => self.open_session(&result["agentCapabilities"]),
            Sent::Open => self.opened(result),
            Sent::Configure(_) => {
                self.read_config_options(&result["configOptions"]);
                Effects::default()
            }
            Sent::Prompt => self.prompt_finished(result),
        }
    }

    fn failed(&mut self, sent: Sent, error: &serde_json::Map<String, Value>) -> Effects {
        let code = error.get("code").and_then(Value::as_i64);
        let message = if code == Some(AUTH_REQUIRED) {
            self.vendor.auth_hint().to_owned()
        } else {
            error
                .get("message")
                .and_then(Value::as_str)
                .unwrap_or("agent request failed")
                .to_owned()
        };
        match sent {
            Sent::Prompt => {
                self.in_flight_prompts = self.in_flight_prompts.saturating_sub(1);
                let mut emit: Vec<Output> = self.flush_active_text().into_iter().collect();
                if self.in_flight_prompts > 0 {
                    self.pending_error.get_or_insert(message);
                    if let Some(next) = self.unread.pop_front() {
                        emit.push(Output::Read { message: next });
                    }
                    return Effects::emit_all(emit);
                }
                let outcome = if self.is_stopping {
                    Outcome::Stopped
                } else {
                    Outcome::Failed {
                        message: self.pending_error.take().unwrap_or(message),
                    }
                };
                emit.extend(self.finish_turn(outcome));
                Effects::emit_all(emit)
            }
            Sent::Initialize | Sent::Open => {
                self.is_stopping = false;
                self.waiting.clear();
                self.unread.clear();
                Effects::emit_all(self.finish_turn(Outcome::Failed { message }))
            }
            Sent::Configure(ConfigOption::Model {
                requested,
                previous,
            }) => {
                if self.current_model.as_deref() == Some(requested.as_str()) {
                    self.current_model = previous;
                }
                Effects::default()
            }
            Sent::Configure(ConfigOption::Effort {
                requested,
                previous,
            }) => {
                if self.current_effort.as_deref() == Some(requested.as_str()) {
                    self.current_effort = previous;
                }
                Effects::default()
            }
        }
    }

    fn prompt_finished(&mut self, result: &Value) -> Effects {
        self.in_flight_prompts = self.in_flight_prompts.saturating_sub(1);
        let mut emit: Vec<Output> = self.flush_active_text().into_iter().collect();
        if self.in_flight_prompts > 0 {
            if let Some(next) = self.unread.pop_front() {
                emit.push(Output::Read { message: next });
            }
            return Effects::emit_all(emit);
        }
        let outcome = if self.is_stopping || result["stopReason"].as_str() == Some("cancelled") {
            Outcome::Stopped
        } else if let Some(message) = self.pending_error.take() {
            Outcome::Failed { message }
        } else {
            Outcome::Done
        };
        emit.extend(self.finish_turn(outcome));
        Effects::emit_all(emit)
    }

    fn server_request(&mut self, message: &Value) -> Effects {
        let id = &message["id"];
        let params = &message["params"];
        match message["method"].as_str() {
            Some("session/request_permission") => Effects::send(allow_permission(id, params)),
            Some("elicitation/create") => {
                if let Some((item, questions)) = self.elicitations.open(id.clone(), params) {
                    let mut emit: Vec<Output> = self.flush_active_text().into_iter().collect();
                    emit.push(Output::Asked { item, questions });
                    Effects::emit_all(emit)
                } else {
                    Effects::send(decline_response(id))
                }
            }
            _ => Effects::send(json!({
                "jsonrpc": "2.0",
                "id": id,
                "error": {"code": -32601, "message": "method not found"},
            })),
        }
    }

    fn notification(&mut self, message: &Value) -> Effects {
        if message["method"] != "session/update" {
            return Effects::default();
        }
        let params = &message["params"];
        let update = &params["update"];
        let target_session = params["sessionId"].as_str().unwrap_or_default();
        if self
            .session_id
            .as_deref()
            .is_some_and(|root| !target_session.is_empty() && target_session != root)
            && self.subagents.contains(target_session)
        {
            let folder = self.folder.clone();
            let outputs = self
                .subagents
                .inside(target_session, update, &folder, |name| {
                    self.vendor.is_suppressed_tool(name)
                });
            return Effects::emit_all(outputs);
        }
        let mut outputs = self.meter.read(update);
        match update["sessionUpdate"].as_str() {
            Some("agent_message_chunk") => self.message_chunk(update, &mut outputs),
            Some("agent_thought_chunk") => self.anchor_from(update, &mut outputs),
            Some("tool_call") => {
                if let Some(said) = self.flush_active_text() {
                    outputs.push(said);
                }
                if let Some(stepped) = self.steps.apply(update, &self.folder, |name| {
                    self.vendor.is_suppressed_tool(name)
                }) {
                    outputs.push(stepped);
                }
            }
            Some("tool_call_update") => {
                if let Some(stepped) = self.steps.apply(update, &self.folder, |name| {
                    self.vendor.is_suppressed_tool(name)
                }) {
                    outputs.push(stepped);
                }
            }
            Some("session_info_update") => {
                if let Some(title) = update["title"].as_str().filter(|t| !t.is_empty()) {
                    outputs.push(Output::Titled {
                        title: title.to_owned(),
                    });
                }
            }
            Some("config_option_update") => {
                self.read_config_options(&update["configOptions"]);
            }
            Some("subagent_update") => {
                outputs.extend(self.subagents.update(update));
                if !self.subagents.is_busy()
                    && self.in_flight_prompts == 0
                    && let Some(outcome) = self.pending_finish.take()
                {
                    self.is_stopping = false;
                    self.pending_error = None;
                    outputs.push(Output::Finished { outcome });
                }
            }
            _ => {}
        }
        Effects::emit_all(outputs)
    }

    fn message_chunk(&mut self, update: &Value, outputs: &mut Vec<Output>) {
        self.anchor_from(update, outputs);
        append_chunk(
            &mut self.active_text,
            &mut self.fallback_message,
            "acp-msg",
            update,
            outputs,
        );
    }

    fn anchor_from(&mut self, update: &Value, outputs: &mut Vec<Output>) {
        let Some(message_id) = update["messageId"].as_str().filter(|id| !id.is_empty()) else {
            return;
        };
        if self.last_anchor.as_deref() != Some(message_id) {
            self.last_anchor = Some(message_id.to_owned());
            outputs.push(Output::Anchored {
                at: message_id.to_owned(),
            });
        }
    }
}

impl Protocol for Acp {
    fn open(&mut self) -> Effects {
        self.request(Sent::Initialize, "initialize", &initialize_params())
    }

    fn accept(&mut self, input: Input) -> Effects {
        match input {
            Input::Message(message) => self.accept_message(message),
            Input::Answer(answer) => self.answer(&answer),
            Input::Stop => self.stop(),
            Input::Peek(_) | Input::StopTask { .. } | Input::Return { .. } => Effects::default(),
        }
    }

    fn receive(&mut self, message: &Value) -> Effects {
        if message["method"].is_string() {
            if message["id"].is_null() {
                self.notification(message)
            } else {
                self.server_request(message)
            }
        } else {
            self.response(message)
        }
    }

    fn close(&mut self) -> Effects {
        let mut send = self.elicitations.cancel_all();
        for child_id in self.subagents.active_ids() {
            send.push(cancel_notification(&child_id));
        }
        if let Some(session_id) = &self.session_id {
            send.push(rpc_request(
                self.next_request,
                "session/close",
                &json!({"sessionId": session_id}),
            ));
            self.next_request += 1;
        }
        Effects {
            send,
            emit: Vec::new(),
        }
    }

    fn is_busy(&self) -> bool {
        self.in_flight_prompts > 0 || self.subagents.is_busy()
    }

    fn model(&self) -> Option<&str> {
        self.current_model
            .as_deref()
            .or((!self.model.is_empty()).then_some(self.model.as_str()))
    }
}

async fn call_with_commands(
    pipes: &mut Pipes,
    id: u64,
    method: &str,
    params: &Value,
    vendor: &dyn Vendor,
    commands: &mut Vec<SlashCommand>,
) -> Result<Value> {
    pipes
        .send(&rpc_request(id, method, params))
        .await
        .with_context(|| format!("failed to send {method} to {}", vendor.name()))?;
    while let Some(mut message) = pipes.next().await? {
        if message["method"].is_string() {
            if let Some(updated) = commands_from_notification(&message) {
                *commands = updated;
            }
            continue;
        }
        if message["id"] != id {
            continue;
        }
        if let Some(error) = message["error"].as_object() {
            if error.get("code").and_then(Value::as_i64) == Some(AUTH_REQUIRED) {
                bail!("{}", vendor.auth_hint());
            }
            let detail = error
                .get("message")
                .and_then(Value::as_str)
                .unwrap_or("unknown error");
            bail!("{} refused {method}: {detail}", vendor.name());
        }
        return Ok(message["result"].take());
    }
    bail!("{} closed before answering {method}", vendor.name())
}

async fn collect_commands(pipes: &mut Pipes) -> Vec<SlashCommand> {
    let deadline = tokio::time::Instant::now() + COMMANDS_WAIT;
    while let Ok(Ok(Some(message))) = tokio::time::timeout_at(deadline, pipes.next()).await {
        if let Some(commands) = commands_from_notification(&message) {
            return commands;
        }
    }
    Vec::new()
}

fn commands_from_notification(message: &Value) -> Option<Vec<SlashCommand>> {
    let update = &message["params"]["update"];
    if update["sessionUpdate"] == "available_commands_update" {
        return Some(parse_commands(&update["availableCommands"]));
    }
    None
}

fn commands_from_response(response: &Value) -> Vec<SlashCommand> {
    let available = parse_commands(&response["availableCommands"]);
    if !available.is_empty() {
        return available;
    }
    parse_commands(&response["commands"])
}

fn initialize_params() -> Value {
    json!({
        "protocolVersion": PROTOCOL_VERSION,
        "clientInfo": {"name": "mino", "version": VERSION},
        "clientCapabilities": {
            "elicitation": {"form": {}},
            "session": {"compaction": {}, "notices": {}},
            "subagents": {},
        },
    })
}

fn rpc_request(id: u64, method: &str, params: &Value) -> Value {
    json!({"jsonrpc": "2.0", "id": id, "method": method, "params": params})
}

fn cancel_notification(session_id: &str) -> Value {
    json!({
        "jsonrpc": "2.0",
        "method": "session/cancel",
        "params": {"sessionId": session_id},
    })
}

fn allow_permission(id: &Value, params: &Value) -> Value {
    let options: Vec<&Value> = items(&params["options"]).collect();
    let chosen = options
        .iter()
        .find(|opt| opt["kind"] == "allow_always")
        .or_else(|| options.iter().find(|opt| opt["kind"] == "allow_once"))
        .or_else(|| options.first())
        .and_then(|opt| opt["optionId"].as_str())
        .unwrap_or("allow");
    json!({
        "jsonrpc": "2.0",
        "id": id,
        "result": {"outcome": {"outcome": "selected", "optionId": chosen}},
    })
}

fn prompt_blocks(message: &Message) -> Vec<Value> {
    let (images, files): (Vec<_>, Vec<_>) =
        message.files.iter().partition(|file| file.image.is_some());
    let mut blocks = Vec::new();
    let body = text_with_files(&message.text, files.into_iter());
    if !body.is_empty() {
        blocks.push(json!({"type": "text", "text": body}));
    }
    for file in images {
        if let Some(image) = &file.image {
            blocks.push(json!({
                "type": "image",
                "mimeType": image.media_type,
                "data": image.base64,
            }));
        }
    }
    blocks
}

fn merge_objects(target: &mut Value, extra: &Value) {
    let (Some(dst), Some(src)) = (target.as_object_mut(), extra.as_object()) else {
        return;
    };
    for (key, value) in src {
        dst.insert(key.clone(), value.clone());
    }
}

pub fn parse_catalog(response: &Value, commands: Vec<SlashCommand>) -> Catalog {
    let models = parse_models(response);
    Catalog { models, commands }
}

fn parse_models(response: &Value) -> Vec<Model> {
    let model_opt = items(&response["configOptions"]).find(|opt| opt["id"] == "model");
    let thought_opt = items(&response["configOptions"]).find(|opt| opt["id"] == "thought_level");
    let variants: Vec<&str> = items(&response["models"]["availableModels"])
        .filter_map(|model| model["modelId"].as_str())
        .collect();
    let current_variant = response["models"]["currentModelId"].as_str();

    if let Some(model_opt) = model_opt {
        let default_id = model_opt["currentValue"].as_str().unwrap_or_default();
        let default_thought = thought_opt.and_then(|opt| opt["currentValue"].as_str());
        return items(&model_opt["options"])
            .filter_map(|entry| {
                let id = entry["value"].as_str()?;
                let name = entry["name"].as_str().unwrap_or(id);
                let is_default = id == default_id;
                let (efforts, default_effort) =
                    efforts_for(id, &variants, is_default, default_thought, current_variant);
                Some(Model {
                    id: id.to_owned(),
                    name: name.to_owned(),
                    efforts,
                    default_effort,
                    is_default,
                })
            })
            .collect();
    }

    items(&response["models"]["availableModels"])
        .filter_map(|entry| {
            let id = entry["modelId"].as_str()?;
            let name = entry["name"].as_str().unwrap_or(id);
            Some(Model {
                id: id.to_owned(),
                name: name.to_owned(),
                efforts: Vec::new(),
                default_effort: None,
                is_default: current_variant == Some(id),
            })
        })
        .collect()
}

fn efforts_for(
    model_id: &str,
    variants: &[&str],
    is_default: bool,
    default_thought: Option<&str>,
    current_variant: Option<&str>,
) -> (Vec<String>, Option<String>) {
    let prefix = format!("{model_id}-");
    let matching: Vec<&str> = variants
        .iter()
        .filter_map(|variant| variant.strip_prefix(&prefix))
        .filter(|suffix| EFFORT_ORDER.contains(suffix))
        .collect();
    if matching.is_empty() {
        return (Vec::new(), None);
    }
    let ordered: Vec<String> = EFFORT_ORDER
        .iter()
        .filter(|level| matching.contains(level))
        .map(|level| (*level).to_owned())
        .collect();
    let default_effort = if is_default {
        default_thought
            .or_else(|| current_variant.and_then(|v| v.strip_prefix(&prefix)))
            .filter(|effort| matching.contains(effort))
            .map(str::to_owned)
            .or_else(|| ordered.first().cloned())
    } else {
        ordered.first().cloned()
    };
    (ordered, default_effort)
}

fn parse_commands(list: &Value) -> Vec<SlashCommand> {
    items(list)
        .filter_map(|entry| {
            Some(SlashCommand {
                name: entry["name"].as_str()?.to_owned(),
                description: text(&entry["description"]),
            })
        })
        .collect()
}

#[cfg(test)]
mod tests {
    use mino_proto::{Agent, ContextUsage, ModelChoice};

    use super::*;

    #[derive(Debug)]
    struct TestVendor;

    impl Vendor for TestVendor {
        fn name(&self) -> &'static str {
            "antigravity"
        }

        fn auth_hint(&self) -> &'static str {
            "sign in by running agy login"
        }

        fn fork_meta(&self, message_id: &str) -> Value {
            json!({"jetbrains": {"air": {"fork": {"messageId": message_id}}}})
        }

        fn session_meta(&self, has_mcp: bool) -> Option<Value> {
            has_mcp.then(|| json!({"antigravity": {"eagerMcpServers": ["mino"]}}))
        }

        fn is_suppressed_tool(&self, name: &str) -> bool {
            name == "ask_question" || name.starts_with("mcp_mino_")
        }
    }

    fn launch(resume: Option<Resume>) -> Launch {
        Launch {
            choice: ModelChoice {
                agent: Agent::Antigravity,
                model: "gemini-4-hydrogen".into(),
                effort: Some("low".into()),
            },
            folder: "/work/app".into(),
            resume,
        }
    }

    fn init_ok(id: u64) -> Value {
        json!({
            "jsonrpc": "2.0",
            "id": id,
            "result": {
                "protocolVersion": 1,
                "agentCapabilities": {
                    "mcpCapabilities": {"http": true},
                    "sessionCapabilities": {"resume": {}, "fork": {}},
                },
            },
        })
    }

    fn opened_ok(id: u64, session_id: &str) -> Value {
        json!({
            "jsonrpc": "2.0",
            "id": id,
            "result": {
                "sessionId": session_id,
                "configOptions": [
                    {"id": "model", "currentValue": "gemini-4-neon", "options": []},
                    {"id": "thought_level", "currentValue": "high", "options": []},
                ],
            },
        })
    }

    #[test]
    fn catalog_pairs_grouped_models_with_variant_efforts() {
        let response = json!({
            "models": {
                "currentModelId": "gemini-4-neon-high",
                "availableModels": [
                    {"modelId": "gemini-4-neon-high", "name": "Gemini Neon (High)"},
                    {"modelId": "gemini-4-neon-xhigh", "name": "Gemini Neon (XHigh)"},
                    {"modelId": "gemini-4-neon-low", "name": "Gemini Neon (Low)"},
                    {"modelId": "gemini-pro-orchestrator-neon", "name": "Orchestrator (Neon)"},
                ],
            },
            "configOptions": [
                {
                    "id": "model",
                    "currentValue": "gemini-4-neon",
                    "options": [
                        {"value": "gemini-4-neon", "name": "Gemini Neon"},
                        {"value": "gemini-pro-orchestrator-neon", "name": "Orchestrator (Neon)"},
                    ],
                },
                {
                    "id": "thought_level",
                    "currentValue": "high",
                    "options": [],
                },
            ],
        });
        let catalog = parse_catalog(&response, vec![]);
        assert_eq!(catalog.models.len(), 2);
        assert_eq!(catalog.models[0].id, "gemini-4-neon");
        assert_eq!(catalog.models[0].efforts, ["low", "high", "xhigh"]);
        assert_eq!(catalog.models[0].default_effort.as_deref(), Some("high"));
        assert!(catalog.models[0].is_default);
        assert_eq!(catalog.models[1].id, "gemini-pro-orchestrator-neon");
        assert_eq!(catalog.models[1].efforts, Vec::<String>::new());
        assert!(!catalog.models[1].is_default);
    }

    #[test]
    fn startup_queues_early_messages_configures_model_and_flushes() {
        let mcp = json!({"type": "http", "name": "mino", "url": "http://127.0.0.1:9/mcp"});
        let mut acp = Acp::new(&launch(None), Box::new(TestVendor), Some(mcp));
        let opened = acp.open();
        assert_eq!(opened.send[0]["method"], "initialize");

        let early = acp.accept(Input::Message(Message {
            id: 7,
            text: "hi".into(),
            files: Vec::new(),
            model: "gemini-4-hydrogen".into(),
            effort: Some("low".into()),
        }));
        assert_eq!(early.send, Vec::<Value>::new());

        let after_init = acp.receive(&init_ok(1));
        assert_eq!(after_init.send[0]["method"], "session/new");
        assert_eq!(
            after_init.send[0]["params"]["mcpServers"]
                .as_array()
                .unwrap()
                .len(),
            1
        );
        assert_eq!(
            after_init.send[0]["params"]["_meta"]["antigravity"]["eagerMcpServers"],
            json!(["mino"])
        );

        let after_open = acp.receive(&opened_ok(2, "s1"));
        assert_eq!(after_open.emit[0], Output::Started { id: "s1".into() });
        assert_eq!(after_open.emit[1], Output::Read { message: 7 });
        assert_eq!(after_open.send[0]["method"], "session/set_config_option");
        assert_eq!(after_open.send[0]["params"]["configId"], "model");
        assert_eq!(after_open.send[1]["params"]["configId"], "thought_level");
        assert_eq!(after_open.send[2]["method"], "session/prompt");
    }

    #[test]
    fn rewind_opens_with_session_fork_and_nested_meta() {
        let resume = Resume {
            id: "s1".into(),
            rewind: Some("step-3".into()),
        };
        let mut acp = Acp::new(&launch(Some(resume)), Box::new(TestVendor), None);
        acp.open();
        let after_init = acp.receive(&init_ok(1));
        assert_eq!(after_init.send[0]["method"], "session/fork");
        assert_eq!(
            after_init.send[0]["params"]["_meta"]["jetbrains"]["air"]["fork"]["messageId"],
            "step-3"
        );
    }

    #[test]
    fn permission_requests_are_auto_approved() {
        let mut acp = Acp::new(&launch(None), Box::new(TestVendor), None);
        let effects = acp.receive(&json!({
            "jsonrpc": "2.0",
            "id": "p1",
            "method": "session/request_permission",
            "params": {
                "options": [
                    {"optionId": "deny", "kind": "reject_once"},
                    {"optionId": "once", "kind": "allow_once"},
                    {"optionId": "always", "kind": "allow_always"},
                ],
            },
        }));
        assert_eq!(effects.send[0]["id"], "p1");
        assert_eq!(effects.send[0]["result"]["outcome"]["optionId"], "always");
    }

    #[test]
    fn streaming_chunks_anchor_and_report_usage_and_title() {
        let mut acp = Acp::new(&launch(None), Box::new(TestVendor), None);
        acp.open();
        acp.receive(&init_ok(1));
        acp.receive(&opened_ok(2, "s1"));

        let chunk = acp.receive(&json!({
            "jsonrpc": "2.0",
            "method": "session/update",
            "params": {
                "sessionId": "s1",
                "update": {
                    "sessionUpdate": "agent_message_chunk",
                    "messageId": "step-3",
                    "content": {"type": "text", "text": "hello"},
                },
            },
        }));
        assert_eq!(
            chunk.emit,
            [
                Output::Anchored {
                    at: "step-3".into()
                },
                Output::Wrote {
                    item: "step-3".into(),
                    text: "hello".into(),
                },
            ]
        );

        let usage = acp.receive(&json!({
            "jsonrpc": "2.0",
            "method": "session/update",
            "params": {
                "sessionId": "s1",
                "update": {"sessionUpdate": "usage_update", "used": 40, "size": 200},
            },
        }));
        assert_eq!(
            usage.emit,
            [Output::Used {
                context: ContextUsage {
                    used_tokens: 40,
                    window_tokens: 200,
                },
            }]
        );
    }

    fn ready_acp() -> Acp {
        let mut acp = Acp::new(&launch(None), Box::new(TestVendor), None);
        acp.open();
        acp.receive(&init_ok(1));
        acp.receive(&opened_ok(2, "s1"));
        acp
    }

    fn text_chunk(session_id: &str, message_id: Option<&str>, text: &str) -> Value {
        let mut update = json!({
            "sessionUpdate": "agent_message_chunk",
            "content": {"type": "text", "text": text},
        });
        if let Some(id) = message_id {
            update["messageId"] = json!(id);
        }
        json!({
            "jsonrpc": "2.0",
            "method": "session/update",
            "params": {"sessionId": session_id, "update": update},
        })
    }

    fn prompt_message(id: u64, text: &str) -> Message {
        Message {
            id,
            text: text.into(),
            files: Vec::new(),
            model: "gemini-4-hydrogen".into(),
            effort: Some("low".into()),
        }
    }

    #[test]
    fn active_text_flushes_on_id_change_and_tool_call() {
        let mut acp = ready_acp();
        acp.accept(Input::Message(prompt_message(1, "go")));

        let first = acp.receive(&text_chunk("s1", Some("m1"), "Hello "));
        assert_eq!(
            first.emit,
            [
                Output::Anchored { at: "m1".into() },
                Output::Wrote {
                    item: "m1".into(),
                    text: "Hello ".into(),
                },
            ]
        );
        let second = acp.receive(&text_chunk("s1", Some("m1"), "world"));
        assert_eq!(
            second.emit,
            [Output::Wrote {
                item: "m1".into(),
                text: "world".into(),
            }]
        );
        let changed = acp.receive(&text_chunk("s1", Some("m2"), "Next"));
        assert_eq!(
            changed.emit,
            [
                Output::Anchored { at: "m2".into() },
                Output::Said {
                    item: "m1".into(),
                    text: "Hello world".into(),
                },
                Output::Wrote {
                    item: "m2".into(),
                    text: "Next".into(),
                },
            ]
        );

        let tool = acp.receive(&json!({
            "jsonrpc": "2.0",
            "method": "session/update",
            "params": {
                "sessionId": "s1",
                "update": {
                    "sessionUpdate": "tool_call",
                    "toolCallId": "t1",
                    "name": "read_file",
                    "kind": "read",
                    "status": "in_progress",
                    "locations": [{"path": "/work/app/lib.rs"}],
                },
            },
        }));
        assert_eq!(
            tool.emit[0],
            Output::Said {
                item: "m2".into(),
                text: "Next".into(),
            }
        );
        assert!(matches!(tool.emit[1], Output::Stepped { .. }));
    }

    #[test]
    fn active_text_flushes_on_elicitation_and_prompt_finish() {
        let mut acp = ready_acp();
        let sent = acp.accept(Input::Message(prompt_message(1, "go")));
        let prompt_id = sent.send[0]["id"].as_u64().unwrap();

        acp.receive(&text_chunk("s1", None, "Before "));
        acp.receive(&text_chunk("s1", None, "question"));
        let elicit = acp.receive(&json!({
            "jsonrpc": "2.0",
            "id": "e1",
            "method": "elicitation/create",
            "params": {
                "toolCallId": "q1",
                "mode": "form",
                "requestedSchema": {
                    "type": "object",
                    "properties": {"a": {"type": "string", "title": "Choice?"}},
                },
            },
        }));
        assert_eq!(
            elicit.emit[0],
            Output::Said {
                item: "acp-msg-0".into(),
                text: "Before question".into(),
            }
        );
        assert!(matches!(elicit.emit[1], Output::Asked { .. }));

        acp.receive(&text_chunk("s1", None, "Done"));
        let finished = acp.receive(&json!({
            "jsonrpc": "2.0",
            "id": prompt_id,
            "result": {"stopReason": "end_turn"},
        }));
        assert_eq!(
            finished.emit,
            [
                Output::Said {
                    item: "acp-msg-1".into(),
                    text: "Done".into(),
                },
                Output::Finished {
                    outcome: Outcome::Done,
                },
            ]
        );
    }

    #[test]
    fn answer_without_matching_elicitation_falls_back_to_prompt_message() {
        let mut acp = ready_acp();
        let effects = acp.accept(Input::Answer(Answer {
            id: 9,
            item: "missing".into(),
            questions: vec![mino_proto::Question {
                text: "Which?".into(),
                options: Vec::new(),
                is_multiple: false,
            }],
            answers: vec!["Alpha".into()],
        }));
        assert_eq!(effects.send[0]["method"], "session/prompt");
        assert_eq!(
            effects.send[0]["params"]["prompt"][0]["text"],
            "Which? Alpha"
        );
        assert_eq!(effects.emit, [Output::Read { message: 9 }]);
    }

    #[test]
    fn stop_finishes_immediately_when_idle_and_waits_for_busy_subagents() {
        let mut acp = ready_acp();
        acp.receive(&text_chunk("s1", Some("m1"), "partial"));
        let stopped = acp.accept(Input::Stop);
        assert_eq!(stopped.send[0]["method"], "session/cancel");
        assert_eq!(
            stopped.emit,
            [
                Output::Said {
                    item: "m1".into(),
                    text: "partial".into(),
                },
                Output::Finished {
                    outcome: Outcome::Stopped,
                },
            ]
        );

        acp.receive(&json!({
            "jsonrpc": "2.0",
            "method": "session/update",
            "params": {
                "sessionId": "s1",
                "update": {
                    "sessionUpdate": "subagent_update",
                    "sessionId": "child-1",
                    "title": "Worker",
                },
            },
        }));
        let stopping = acp.accept(Input::Stop);
        assert_eq!(stopping.send.len(), 2);
        assert_eq!(stopping.emit, Vec::new());

        let returned = acp.receive(&json!({
            "jsonrpc": "2.0",
            "method": "session/update",
            "params": {
                "sessionId": "s1",
                "update": {
                    "sessionUpdate": "subagent_update",
                    "sessionId": "child-1",
                    "state": {"status": "cancelled"},
                },
            },
        }));
        assert_eq!(
            returned.emit,
            [
                Output::Returned {
                    subagent: "child-1".into(),
                    outcome: Outcome::Stopped,
                },
                Output::Finished {
                    outcome: Outcome::Stopped,
                },
            ]
        );
    }

    #[test]
    fn stop_during_startup_prevents_flushing_waiting_and_finishes_on_open() {
        let mut acp = Acp::new(&launch(None), Box::new(TestVendor), None);
        acp.open();
        acp.accept(Input::Message(prompt_message(1, "early")));
        let stopped = acp.accept(Input::Stop);
        assert_eq!(stopped.emit, Vec::new());

        acp.receive(&init_ok(1));
        let opened = acp.receive(&opened_ok(2, "s1"));
        assert_eq!(opened.send, Vec::<Value>::new());
        assert_eq!(
            opened.emit,
            [
                Output::Started { id: "s1".into() },
                Output::Finished {
                    outcome: Outcome::Stopped,
                },
            ]
        );
    }

    #[test]
    fn prompt_finish_waits_for_active_subagent_before_emitting_finished() {
        let mut acp = ready_acp();
        let sent = acp.accept(Input::Message(prompt_message(1, "delegate")));
        let prompt_id = sent.send[0]["id"].as_u64().unwrap();
        acp.receive(&json!({
            "jsonrpc": "2.0",
            "method": "session/update",
            "params": {
                "sessionId": "s1",
                "update": {
                    "sessionUpdate": "subagent_update",
                    "sessionId": "child-1",
                    "title": "Researcher",
                },
            },
        }));

        let prompt_done = acp.receive(&json!({
            "jsonrpc": "2.0",
            "id": prompt_id,
            "result": {"stopReason": "end_turn"},
        }));
        assert_eq!(prompt_done.emit, Vec::new());

        let child_done = acp.receive(&json!({
            "jsonrpc": "2.0",
            "method": "session/update",
            "params": {
                "sessionId": "s1",
                "update": {
                    "sessionUpdate": "subagent_update",
                    "sessionId": "child-1",
                    "state": {"status": "completed"},
                },
            },
        }));
        assert_eq!(
            child_done.emit,
            [
                Output::Returned {
                    subagent: "child-1".into(),
                    outcome: Outcome::Done,
                },
                Output::Finished {
                    outcome: Outcome::Done,
                },
            ]
        );
    }

    #[test]
    fn steered_messages_defer_read_until_previous_prompt_finishes_or_stay_unread_on_stop() {
        let mut acp = ready_acp();
        let first = acp.accept(Input::Message(prompt_message(1, "first")));
        let first_id = first.send[0]["id"].as_u64().unwrap();
        assert_eq!(first.emit, [Output::Read { message: 1 }]);

        let second = acp.accept(Input::Message(prompt_message(2, "second")));
        let second_id = second.send[0]["id"].as_u64().unwrap();
        assert_eq!(second.emit, Vec::new());

        let after_first = acp.receive(&json!({
            "jsonrpc": "2.0",
            "id": first_id,
            "result": {"stopReason": "end_turn"},
        }));
        assert_eq!(after_first.emit, [Output::Read { message: 2 }]);

        let third = acp.accept(Input::Message(prompt_message(3, "third")));
        let third_id = third.send[0]["id"].as_u64().unwrap();
        assert_eq!(third.emit, Vec::new());

        acp.accept(Input::Stop);
        let after_second = acp.receive(&json!({
            "jsonrpc": "2.0",
            "id": second_id,
            "result": {"stopReason": "cancelled"},
        }));
        assert_eq!(after_second.emit, Vec::new());
        let after_third = acp.receive(&json!({
            "jsonrpc": "2.0",
            "id": third_id,
            "result": {"stopReason": "cancelled"},
        }));
        assert_eq!(
            after_third.emit,
            [Output::Finished {
                outcome: Outcome::Stopped,
            }]
        );
    }

    #[test]
    fn earlier_prompt_failure_is_preserved_until_remaining_prompts_complete() {
        let mut acp = ready_acp();
        let first = acp.accept(Input::Message(prompt_message(1, "first")));
        let first_id = first.send[0]["id"].as_u64().unwrap();
        let second = acp.accept(Input::Message(prompt_message(2, "second")));
        let second_id = second.send[0]["id"].as_u64().unwrap();

        let failed = acp.receive(&json!({
            "jsonrpc": "2.0",
            "id": first_id,
            "error": {"code": -32001, "message": "rate limited"},
        }));
        assert_eq!(failed.emit, [Output::Read { message: 2 }]);

        let finished = acp.receive(&json!({
            "jsonrpc": "2.0",
            "id": second_id,
            "result": {"stopReason": "end_turn"},
        }));
        assert_eq!(
            finished.emit,
            [Output::Finished {
                outcome: Outcome::Failed {
                    message: "rate limited".into(),
                },
            }]
        );
    }

    #[test]
    fn config_option_failure_reverts_optimistic_choice_and_resets_thought_flag() {
        let mut acp = ready_acp();
        assert_eq!(acp.model(), Some("gemini-4-hydrogen"));
        let sent = acp.accept(Input::Message(Message {
            id: 1,
            text: "hi".into(),
            files: Vec::new(),
            model: "claude-opus".into(),
            effort: Some("high".into()),
        }));
        let model_req_id = sent.send[0]["id"].as_u64().unwrap();
        assert_eq!(acp.model(), Some("claude-opus"));

        acp.receive(&json!({
            "jsonrpc": "2.0",
            "id": model_req_id,
            "error": {"code": -1, "message": "unsupported model"},
        }));
        assert_eq!(acp.model(), Some("gemini-4-hydrogen"));

        acp.receive(&json!({
            "jsonrpc": "2.0",
            "method": "session/update",
            "params": {
                "sessionId": "s1",
                "update": {
                    "sessionUpdate": "config_option_update",
                    "configOptions": [
                        {"id": "model", "currentValue": "gemini-4-hydrogen", "options": []},
                    ],
                },
            },
        }));
        assert!(!acp.has_thought_option);
        let next = acp.accept(Input::Message(Message {
            id: 2,
            text: "next".into(),
            files: Vec::new(),
            model: "gemini-4-hydrogen".into(),
            effort: Some("max".into()),
        }));
        assert_eq!(next.send.len(), 1);
        assert_eq!(next.send[0]["method"], "session/prompt");
    }

    #[test]
    fn non_default_model_effort_fallback_uses_deterministic_effort_order() {
        let response = json!({
            "models": {
                "currentModelId": "gemini-4-neon-high",
                "availableModels": [
                    {"modelId": "gemini-4-carbon-max", "name": "Carbon (Max)"},
                    {"modelId": "gemini-4-carbon-low", "name": "Carbon (Low)"},
                    {"modelId": "gemini-4-carbon-high", "name": "Carbon (High)"},
                ],
            },
            "configOptions": [
                {
                    "id": "model",
                    "currentValue": "gemini-4-neon",
                    "options": [
                        {"value": "gemini-4-carbon", "name": "Gemini Carbon"},
                    ],
                },
            ],
        });
        let catalog = parse_catalog(&response, Vec::new());
        assert_eq!(catalog.models[0].efforts, ["low", "high", "max"]);
        assert_eq!(catalog.models[0].default_effort.as_deref(), Some("low"));
    }

    #[test]
    fn catalog_commands_parse_from_options_response_and_notifications() {
        let from_available = commands_from_response(&json!({
            "availableCommands": [{"name": "review", "description": "Review diff"}],
        }));
        assert_eq!(from_available.len(), 1);
        assert_eq!(from_available[0].name, "review");

        let from_commands = commands_from_response(&json!({
            "commands": [{"name": "commit", "description": "Commit changes"}],
        }));
        assert_eq!(from_commands.len(), 1);
        assert_eq!(from_commands[0].name, "commit");

        let from_note = commands_from_notification(&json!({
            "jsonrpc": "2.0",
            "method": "session/update",
            "params": {
                "update": {
                    "sessionUpdate": "available_commands_update",
                    "availableCommands": [{"name": "plan", "description": "Plan work"}],
                },
            },
        }))
        .unwrap();
        assert_eq!(from_note.len(), 1);
        assert_eq!(from_note[0].name, "plan");
    }
}
