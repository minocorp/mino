mod diff;
mod elicitation;
mod meter;
mod steps;
mod subagents;

use std::collections::HashMap;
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
    Answer, Catalog, Input, Launch, Message, Output, Resume, items, text, text_with_files,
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
    let init = call(&mut pipes, 1, "initialize", &initialize_params(), vendor).await?;
    let has_options = init["agentCapabilities"]["sessionCapabilities"]["options"].is_object();
    if has_options
        && let Ok(options) = call(
            &mut pipes,
            2,
            "session/options",
            &json!({"cwd": folder}),
            vendor,
        )
        .await
    {
        let catalog = parse_catalog(&options, Vec::new());
        pipes.close().await;
        return Ok(CatalogProbe {
            catalog,
            temp_session: None,
        });
    }
    let opened = call(
        &mut pipes,
        2,
        "session/new",
        &json!({"cwd": folder, "mcpServers": []}),
        vendor,
    )
    .await?;
    let temp_session = opened["sessionId"].as_str().map(str::to_owned);
    let commands = collect_commands(&mut pipes).await;
    if let Some(session_id) = &temp_session {
        let _ = call(
            &mut pipes,
            3,
            "session/close",
            &json!({"sessionId": session_id}),
            vendor,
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
    in_flight_prompts: usize,
    requests: HashMap<u64, Sent>,
    next_request: u64,
    waiting: Vec<Message>,
    last_anchor: Option<String>,
    fallback_message: u64,
    steps: Steps,
    elicitations: Elicitations,
    meter: Meter,
    subagents: Subagents,
}

#[derive(Debug, Clone, Copy)]
enum Sent {
    Initialize,
    Open,
    Configure,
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
            in_flight_prompts: 0,
            requests: HashMap::new(),
            next_request: 1,
            waiting: Vec::new(),
            last_anchor: None,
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
        let mut effects = Effects::emit(Output::Started { id });
        effects = effects.and(self.sync_choice(&self.model.clone(), self.effort.clone()));
        self.is_ready = true;
        effects.and(self.flush_waiting())
    }

    fn read_config_options(&mut self, options: &Value) {
        for option in items(options) {
            match option["id"].as_str() {
                Some("model") => {
                    self.current_model = option["currentValue"].as_str().map(str::to_owned);
                }
                Some("thought_level") => {
                    self.has_thought_option = true;
                    self.current_effort = option["currentValue"].as_str().map(str::to_owned);
                }
                _ => {}
            }
        }
    }

    fn sync_choice(&mut self, model: &str, effort: Option<String>) -> Effects {
        let Some(session_id) = self.session_id.clone() else {
            return Effects::default();
        };
        let mut effects = Effects::default();
        if !model.is_empty() && self.current_model.as_deref() != Some(model) {
            self.current_model = Some(model.to_owned());
            effects = effects.and(self.request(
                Sent::Configure,
                "session/set_config_option",
                &json!({"sessionId": session_id, "configId": "model", "value": model}),
            ));
        }
        if let Some(effort) = effort
            && self.has_thought_option
            && self.current_effort.as_deref() != Some(effort.as_str())
        {
            self.current_effort = Some(effort.clone());
            effects = effects.and(self.request(
                Sent::Configure,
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

    fn send_message(&mut self, message: Message) -> Effects {
        let Some(session_id) = self.session_id.clone() else {
            self.waiting.push(message);
            return Effects::default();
        };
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
        effects.and(Effects::emit(Output::Read {
            message: message.id,
        }))
    }

    fn answer(&mut self, answer: &Answer) -> Effects {
        match self.elicitations.answer(answer) {
            Some(response) => Effects::send(response),
            None => Effects::default(),
        }
    }

    fn stop(&mut self) -> Effects {
        let mut send = self.elicitations.cancel_all();
        if let Some(session_id) = &self.session_id {
            send.push(cancel_notification(session_id));
        }
        for child_id in self.subagents.active_ids() {
            send.push(cancel_notification(&child_id));
        }
        Effects {
            send,
            emit: Vec::new(),
        }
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
            Sent::Configure => {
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
                if self.in_flight_prompts == 0 {
                    let cleared = self.meter.clear_delay().into_iter().collect();
                    Effects::emit_all(cleared).and(Effects::finished(Outcome::Failed { message }))
                } else {
                    Effects::default()
                }
            }
            Sent::Initialize | Sent::Open => Effects::finished(Outcome::Failed { message }),
            Sent::Configure => Effects::default(),
        }
    }

    fn prompt_finished(&mut self, result: &Value) -> Effects {
        self.in_flight_prompts = self.in_flight_prompts.saturating_sub(1);
        if self.in_flight_prompts > 0 {
            return Effects::default();
        }
        self.fallback_message += 1;
        let outcome = match result["stopReason"].as_str() {
            Some("cancelled") => Outcome::Stopped,
            _ => Outcome::Done,
        };
        let cleared = self.meter.clear_delay().into_iter().collect();
        Effects::emit_all(cleared).and(Effects::finished(outcome))
    }

    fn server_request(&mut self, message: &Value) -> Effects {
        let id = &message["id"];
        let params = &message["params"];
        match message["method"].as_str() {
            Some("session/request_permission") => Effects::send(allow_permission(id, params)),
            Some("elicitation/create") => {
                if let Some((item, questions)) = self.elicitations.open(id.clone(), params) {
                    Effects::emit(Output::Asked { item, questions })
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
            Some("tool_call" | "tool_call_update") => {
                self.fallback_message += 1;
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
            }
            _ => {}
        }
        Effects::emit_all(outputs)
    }

    fn message_chunk(&mut self, update: &Value, outputs: &mut Vec<Output>) {
        self.anchor_from(update, outputs);
        let text = update["content"]["text"].as_str().unwrap_or_default();
        if text.is_empty() {
            return;
        }
        let item = update["messageId"].as_str().map_or_else(
            || format!("acp-msg-{}", self.fallback_message),
            str::to_owned,
        );
        outputs.push(Output::Wrote {
            item,
            text: text.to_owned(),
        });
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
            Input::Message(message) => {
                if self.is_ready {
                    self.send_message(message)
                } else {
                    self.waiting.push(message);
                    Effects::default()
                }
            }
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
}

async fn call(
    pipes: &mut Pipes,
    id: u64,
    method: &str,
    params: &Value,
    vendor: &dyn Vendor,
) -> Result<Value> {
    pipes
        .send(&rpc_request(id, method, params))
        .await
        .with_context(|| format!("failed to send {method} to {}", vendor.name()))?;
    while let Some(mut message) = pipes.next().await? {
        if message["id"] != id || message["method"].is_string() {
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
        let update = &message["params"]["update"];
        if update["sessionUpdate"] == "available_commands_update" {
            return parse_commands(&update["availableCommands"]);
        }
    }
    Vec::new()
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
    } else {
        matching.first().map(|effort| (*effort).to_owned())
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
}
