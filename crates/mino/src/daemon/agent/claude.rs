mod background;
mod meter;

use std::collections::{HashMap, HashSet};
use std::path::{Path, PathBuf};

use anyhow::{Context, Result};
use serde_json::{Value, json};
use tokio::process::Command;
use tokio::sync::mpsc;
use uuid::Uuid;

use mino_client::VERSION;
use mino_proto::{
    Action, EndedTask, Model, Outcome, Question, QuestionOption, SlashCommand, Step, StepStatus,
};

use crate::daemon::agent::claude::background::{Background, Launched};
use crate::daemon::agent::claude::meter::Meter;
use crate::daemon::agent::process::{Effects, Pipes, Protocol};
use crate::daemon::agent::tools::{NAMESPACE, TOOLS, ToolCall, UNAVAILABLE};
use crate::daemon::agent::{
    Answer, Catalog, Delegation, Input, Launch, Message, Output, Peek, answer_text, command_detail,
    count_lines, first_line, items, relative, signed_lines, text, text_with_files,
};
use crate::daemon::shell;

const DEFAULT_MODEL: &str = "default";
const PINNED_PREFIX: &str = "claude-";
const QUESTION_TOOL: &str = "AskUserQuestion";
const SUBAGENT_TASK: &str = "local_agent";
const TOOL_USE_ID: &str = "claudecode/toolUseId";

pub async fn launch_command(launch: &Launch) -> Result<Command> {
    let mut cmd = base_command(&launch.folder).await?;
    cmd.args([
        "--include-partial-messages",
        "--model",
        &launch.choice.model,
    ]);
    if let Some(effort) = &launch.choice.effort {
        cmd.args(["--effort", effort]);
    }
    if let Some(resume) = &launch.resume {
        cmd.args(["--resume", &resume.id]);
        if let Some(rewind) = &resume.rewind {
            cmd.args(["--resume-session-at", rewind]);
        }
    }
    Ok(cmd)
}

pub async fn catalog(folder: &Path) -> Result<Catalog> {
    let mut pipes = Pipes::open(base_command(folder).await?)?;
    pipes
        .send(&control(
            "catalog",
            &json!({"subtype": "initialize", "hooks": null}),
        ))
        .await
        .context("failed to ask claude for its models")?;
    while let Some(message) = pipes.next().await? {
        if message["type"] == "control_response" {
            let catalog = parse_catalog(&message["response"]["response"]);
            pipes.close().await;
            return Ok(catalog);
        }
    }
    let error = pipes.close().await;
    Err(anyhow::Error::msg(error)).context("claude did not list its models")
}

#[derive(Debug)]
pub struct Claude {
    folder: PathBuf,
    model: String,
    effort: Option<String>,
    is_titled: bool,
    is_answering: bool,
    interrupt: Option<String>,
    subagents: HashSet<String>,
    delegated: HashMap<String, String>,
    subagent_calls: HashSet<String>,
    unread: HashMap<String, u64>,
    questions: HashMap<String, Value>,
    running: HashMap<String, Running>,
    writing: Option<String>,
    background: Background,
    asked: HashMap<String, Asked>,
    ended: Option<EndedTask>,
    meter: Meter,
    next_request: u64,
}

#[derive(Debug)]
enum Asked {
    Peek {
        launched: Launched,
        reply: mpsc::Sender<String>,
    },
    Last {
        launched: Launched,
        status: StepStatus,
    },
}

impl Claude {
    pub fn new(launch: &Launch) -> Self {
        Self {
            folder: launch.folder.clone(),
            model: launch.choice.model.clone(),
            effort: launch.choice.effort.clone(),
            is_titled: launch.resume.is_some(),
            is_answering: false,
            interrupt: None,
            subagents: HashSet::new(),
            delegated: HashMap::new(),
            subagent_calls: HashSet::new(),
            unread: HashMap::new(),
            questions: HashMap::new(),
            running: HashMap::new(),
            writing: None,
            background: Background::default(),
            asked: HashMap::new(),
            ended: None,
            meter: Meter::default(),
            next_request: 1,
        }
    }

    fn request(&mut self, request: &Value) -> Effects {
        let id = format!("mino-{}", self.next_request);
        self.next_request += 1;
        Effects::send(control(&id, request))
    }

    fn message(&mut self, message: &Message) -> Effects {
        let mut effects = self.choose(message);
        let uuid = Uuid::new_v4().to_string();
        effects = effects.and(Effects::send(user_message(
            &uuid,
            &message_content(message),
        )));
        self.unread.insert(uuid, message.id);
        if !self.is_titled {
            self.is_titled = true;
            effects = effects.and(self.request(&json!({
                "subtype": "generate_session_title",
                "description": message.text,
                "persist": false,
            })));
        }
        effects
    }

    fn choose(&mut self, message: &Message) -> Effects {
        let mut effects = Effects::default();
        if self.model != message.model {
            self.model.clone_from(&message.model);
            effects = effects.and(self.request(&json!({
                "subtype": "set_model",
                "model": message.model,
            })));
        }
        if self.effort != message.effort {
            self.effort.clone_from(&message.effort);
            effects = effects.and(self.request(&json!({
                "subtype": "apply_flag_settings",
                "settings": {"effortLevel": message.effort},
            })));
        }
        effects
    }

    fn answer(&mut self, answer: &Answer) -> Effects {
        let Some(mut input) = self.questions.remove(&answer.item) else {
            let content = json!([{"type": "text", "text": answer_text(answer)}]);
            return Effects::send(user_message(&Uuid::new_v4().to_string(), &content));
        };
        input["answers"] = answer
            .questions
            .iter()
            .zip(&answer.answers)
            .map(|(question, answer)| (question.text.clone(), Value::from(answer.as_str())))
            .collect();
        Effects::send(allow(&answer.item, &input))
    }

    fn stop(&mut self) -> Effects {
        self.questions.clear();
        let unread: Vec<String> = self.unread.drain().map(|(uuid, _)| uuid).collect();
        unread
            .iter()
            .map(|uuid| {
                self.request(&json!({"subtype": "cancel_async_message", "message_uuid": uuid}))
            })
            .collect::<Effects>()
            .and(self.interrupt())
    }

    fn interrupt(&mut self) -> Effects {
        self.interrupt = Some(format!("mino-{}", self.next_request));
        self.request(&json!({"subtype": "interrupt"}))
    }

    fn ask(&mut self, task: &str, asked: Asked) -> Effects {
        self.asked
            .insert(format!("mino-{}", self.next_request), asked);
        self.request(&json!({"subtype": "get_task_output", "task_id": task}))
    }

    fn peek(&mut self, peek: Peek) -> Effects {
        let Some(launched) = self.background.launched(&peek.task).cloned() else {
            return Effects::default();
        };
        let reply = peek.reply;
        self.ask(&peek.task, Asked::Peek { launched, reply })
    }

    fn stop_task(&mut self, task: &str) -> Effects {
        self.request(&json!({"subtype": "stop_task", "task_id": task}))
    }

    fn told(asked: Asked, response: &Value) -> Effects {
        let Some(output) = response["response"]["output"].as_str() else {
            return Effects::default();
        };
        match asked {
            Asked::Peek { launched, reply } => {
                let _ = reply.try_send(launched.detail(output));
                Effects::default()
            }
            Asked::Last { launched, status } => {
                Effects::emit(launched.stepped(status, launched.detail(output)))
            }
        }
    }

    fn responded(&mut self, message: &Value) -> Effects {
        let response = &message["response"];
        let asked = response["request_id"]
            .as_str()
            .and_then(|id| self.asked.remove(id));
        if let Some(asked) = asked {
            return Self::told(asked, response);
        }
        let is_interrupted = self.interrupt.is_some()
            && message["response"]["request_id"].as_str() == self.interrupt.as_deref();
        if !is_interrupted || self.is_answering {
            return titled(message);
        }
        self.interrupt = None;
        self.subagents.clear();
        Effects::finished(Outcome::Stopped)
    }

    fn background_changed(&mut self, message: &Value) -> Effects {
        self.subagents = items(&message["tasks"])
            .filter(|task| task["task_type"] == SUBAGENT_TASK)
            .map(|task| text(&task["task_id"]))
            .collect();
        let Some(lost) = self.background.replace(message) else {
            return Effects::default();
        };
        let mut emit: Vec<Output> = lost
            .into_iter()
            .map(|launched| launched.stepped(StepStatus::Stopped, launched.detail("")))
            .collect();
        emit.push(Output::Background {
            tasks: self.background.running().to_vec(),
        });
        Effects::emit_all(emit)
    }

    fn started(&mut self, message: &Value) -> Effects {
        let woke = self
            .ended
            .take()
            .filter(|_| !self.is_answering)
            .map_or_else(Effects::default, |by| Effects::emit(Output::Woke { by }));
        self.is_answering = true;
        started(message).and(woke)
    }

    fn stream(&mut self, message: &Value) -> Effects {
        let event = &message["event"];
        match event["type"].as_str() {
            Some("content_block_start") => {
                self.writing = None;
                Effects::default()
            }
            Some("content_block_delta") => {
                let delta = &event["delta"];
                let Some(text) = text_of(delta) else {
                    return Effects::default();
                };
                let item = self
                    .writing
                    .get_or_insert_with(|| Uuid::new_v4().to_string());
                Effects::emit(Output::Wrote {
                    item: item.clone(),
                    text: text.to_owned(),
                })
            }
            _ => Effects::default(),
        }
    }

    fn assistant(&mut self, message: &Value) -> Effects {
        if !message["error"].is_null() {
            self.writing = None;
            return Effects::default();
        }
        let mut writing = self.writing.take();
        let mut emit = self.blocks(message, &mut writing);
        self.writing = writing;
        if let Some(uuid) = message["uuid"].as_str() {
            emit.push(Output::Anchored { at: uuid.into() });
        }
        Effects {
            send: Vec::new(),
            emit,
        }
    }

    fn blocks(&mut self, message: &Value, writing: &mut Option<String>) -> Vec<Output> {
        let mut outputs = Vec::new();
        for block in items(&message["message"]["content"]) {
            if block["type"] == "tool_use" {
                outputs.extend(self.tool_use(block));
            } else if let Some(text) = text_of(block) {
                let item = writing.take().unwrap_or_else(|| Uuid::new_v4().to_string());
                outputs.push(Output::Said {
                    item,
                    text: text.to_owned(),
                });
            }
        }
        outputs
    }

    fn inside(&mut self, message: &Value) -> Effects {
        let tool = message["parent_tool_use_id"].as_str().unwrap_or_default();
        let Some(subagent) = self.delegated.get(tool).cloned() else {
            return Effects::default();
        };
        self.subagent_calls.extend(calls_to_mino(message));
        let outputs = match message["type"].as_str() {
            Some("assistant") if message["error"].is_null() => self.blocks(message, &mut None),
            Some("user") => self.tool_results(message, Some(&subagent)).emit,
            _ => Vec::new(),
        };
        let emit = outputs
            .into_iter()
            .map(|output| Output::Inside {
                subagent: subagent.clone(),
                output: Box::new(output),
            })
            .collect();
        Effects {
            send: Vec::new(),
            emit,
        }
    }

    fn delegated(&mut self, message: &Value) -> Effects {
        if message["task_type"] != SUBAGENT_TASK {
            return self
                .background
                .started(message)
                .map_or_else(Effects::default, |running| {
                    let tasks = running.to_vec();
                    Effects::emit(Output::Background { tasks })
                });
        }
        let subagent = text(&message["task_id"]);
        let item = text(&message["tool_use_id"]);
        self.delegated.insert(item.clone(), subagent.clone());
        Effects::emit(Output::Delegated {
            item,
            delegation: Delegation {
                subagent,
                name: text(&message["description"]),
                role: message["subagent_type"].as_str().map(str::to_owned),
                prompt: text(&message["prompt"]),
            },
        })
    }

    fn returned(&mut self, message: &Value) -> Effects {
        let subagent = text(&message["task_id"]);
        if !self.delegated.values().any(|known| *known == subagent) {
            return self.ended(&subagent, message);
        }
        let outcome = match message["status"].as_str() {
            Some("completed") => Outcome::Done,
            Some("stopped") => Outcome::Stopped,
            _ => Outcome::Failed {
                message: text(&message["summary"]),
            },
        };
        Effects::emit(Output::Returned { subagent, outcome })
    }

    fn ended(&mut self, task: &str, message: &Value) -> Effects {
        let title = self.background.title(task);
        let Some(launched) = self.background.end(task) else {
            return Effects::default();
        };
        let status = match message["status"].as_str() {
            Some("completed") => StepStatus::Done,
            Some("stopped") => StepStatus::Stopped,
            _ => StepStatus::Failed,
        };
        if status != StepStatus::Stopped && !self.is_answering {
            self.ended = Some(EndedTask { title, status });
        }
        let stepped = Effects::emit(launched.stepped(status, launched.detail("")));
        if !launched.has_output() {
            return stepped;
        }
        stepped.and(self.ask(task, Asked::Last { launched, status }))
    }

    fn tool_use(&mut self, block: &Value) -> Option<Output> {
        let item = block["id"].as_str()?;
        let name = block["name"].as_str()?;
        if name == QUESTION_TOOL || is_tool_of_mino(name) {
            return None;
        }
        let step = step_of(name, &block["input"], &self.folder);
        let command = block["input"]["command"].as_str().unwrap_or_default();
        let running = Running {
            step: step.clone(),
            command: command.to_owned(),
        };
        self.running.insert(item.to_owned(), running);
        Some(Output::Stepped {
            item: item.to_owned(),
            step,
            detail: String::new(),
        })
    }

    fn tool_results(&mut self, message: &Value, subagent: Option<&str>) -> Effects {
        let emit = items(&message["message"]["content"])
            .filter(|block| block["type"] == "tool_result")
            .filter_map(|block| {
                let item = block["tool_use_id"].as_str()?;
                let running = self.running.remove(item)?;
                if self.delegated.contains_key(item) {
                    return None;
                }
                if let Some(task) = self.background.task_of(item) {
                    let launched = Launched::new(item, running, subagent);
                    let stepped = launched.running();
                    self.background.launch(task, launched);
                    return Some(stepped);
                }
                let status = if self.interrupt.is_some() {
                    StepStatus::Stopped
                } else if block["is_error"] == true {
                    StepStatus::Failed
                } else {
                    StepStatus::Done
                };
                let detail = detail_of(&running, block, &message["tool_use_result"]);
                Some(finish(item, running.step, status, detail))
            })
            .collect();
        Effects {
            send: Vec::new(),
            emit,
        }
    }

    fn lifecycle(&mut self, message: &Value) -> Effects {
        if message["state"] != "started" {
            return Effects::default();
        }
        let read = message["command_uuid"]
            .as_str()
            .and_then(|uuid| self.unread.remove(uuid));
        read.map_or_else(Effects::default, |message| {
            Effects::emit(Output::Read { message })
        })
    }

    fn control_request(&mut self, message: &Value) -> Effects {
        let request = &message["request"];
        let Some(id) = message["request_id"].as_str() else {
            return Effects::default();
        };
        if request["subtype"] == "mcp_message" {
            return self.mcp_message(id, &request["message"]);
        }
        if request["subtype"] != "can_use_tool" {
            return Effects::send(json!({
                "type": "control_response",
                "response": {"subtype": "error", "request_id": id, "error": "not supported"},
            }));
        }
        if request["tool_name"] != QUESTION_TOOL {
            return Effects::send(allow(id, &request["input"]));
        }
        self.questions
            .insert(id.to_owned(), request["input"].clone());
        Effects::emit(Output::Asked {
            item: id.to_owned(),
            questions: items(&request["input"]["questions"])
                .map(parse_question)
                .collect(),
        })
    }

    fn mcp_message(&mut self, request: &str, message: &Value) -> Effects {
        let id = json!({"request": request, "message": message["id"]});
        let params = &message["params"];
        match message["method"].as_str() {
            Some("initialize") => mcp_answer(&id, &mcp_server(params)),
            Some("tools/list") => mcp_answer(&id, &json!({"tools": mcp_tools()})),
            Some("tools/call") => self.called(id, params),
            _ => mcp_answer(&id, &json!({})),
        }
    }

    fn called(&mut self, id: Value, params: &Value) -> Effects {
        let item = params["_meta"][TOOL_USE_ID].as_str().unwrap_or_default();
        let is_from_subagent = self.subagent_calls.remove(item);
        let name = params["name"].as_str().unwrap_or_default();
        match ToolCall::parse(name, &params["arguments"]) {
            Some(call) if !is_from_subagent => Effects::emit(Output::Called { id, call }),
            _ => returned(&id, Err(UNAVAILABLE.to_owned())),
        }
    }

    fn result(&mut self, message: &Value) -> Effects {
        self.writing = None;
        self.is_answering = false;
        if self.interrupt.is_some() && !self.subagents.is_empty() {
            return self.interrupt();
        }
        if self.interrupt.take().is_some() {
            return Effects::finished(Outcome::Stopped);
        }
        if !self.unread.is_empty() {
            return Effects::default();
        }
        if message["is_error"] != true {
            return if self.subagents.is_empty() {
                Effects::finished(Outcome::Done)
            } else {
                Effects::default()
            };
        }
        let errors: Vec<&str> = items(&message["errors"])
            .filter_map(Value::as_str)
            .collect();
        let message = message["result"]
            .as_str()
            .map_or_else(|| errors.join("\n"), str::to_owned);
        Effects::finished(Outcome::Failed { message })
    }
}

impl Protocol for Claude {
    fn open(&mut self) -> Effects {
        self.request(&json!({
            "subtype": "initialize",
            "hooks": null,
            "sdkMcpServers": [NAMESPACE],
        }))
    }

    fn accept(&mut self, input: Input) -> Effects {
        match input {
            Input::Message(message) => {
                self.is_answering = true;
                self.message(&message)
            }
            Input::Answer(answer) => {
                self.is_answering = true;
                self.answer(&answer)
            }
            Input::Stop => self.stop(),
            Input::Peek(peek) => self.peek(peek),
            Input::StopTask { task } => self.stop_task(&task),
            Input::Return { id, result } => returned(&id, result),
        }
    }

    fn receive(&mut self, message: &Value) -> Effects {
        if message["parent_tool_use_id"].is_string() {
            return self.inside(message);
        }
        let metered = Effects::emit_all(self.meter.read(message));
        metered.and(match message["type"].as_str() {
            Some("system") if message["subtype"] == "task_started" => self.delegated(message),
            Some("system") if message["subtype"] == "task_notification" => self.returned(message),
            Some("system") if message["subtype"] == "init" => self.started(message),
            Some("system") if message["subtype"] == "background_tasks_changed" => {
                self.background_changed(message)
            }
            Some("stream_event") => self.stream(message),
            Some("assistant") => self.assistant(message),
            Some("user") => self.tool_results(message, None),
            Some("command_lifecycle") => self.lifecycle(message),
            Some("control_request") => self.control_request(message),
            Some("control_response") => self.responded(message),
            Some("result") => self.result(message),
            _ => Effects::default(),
        })
    }

    fn close(&mut self) -> Effects {
        let tasks = self.background.running().iter().map(|task| task.id.clone());
        let tasks: Vec<String> = tasks.chain(self.subagents.clone()).collect();
        tasks.iter().map(|task| self.stop_task(task)).collect()
    }

    fn is_busy(&self) -> bool {
        self.is_answering || !self.subagents.is_empty() || !self.background.running().is_empty()
    }
}

#[derive(Debug)]
struct Running {
    step: Step,
    command: String,
}

async fn base_command(folder: &Path) -> Result<Command> {
    let mut cmd = shell::command("claude").await?;
    cmd.current_dir(folder).args([
        "--print",
        "--verbose",
        "--input-format",
        "stream-json",
        "--output-format",
        "stream-json",
        "--permission-prompt-tool",
        "stdio",
        "--permission-mode",
        "bypassPermissions",
        "--allow-dangerously-skip-permissions",
    ]);
    Ok(cmd)
}

fn control(id: &str, request: &Value) -> Value {
    json!({"type": "control_request", "request_id": id, "request": request})
}

fn respond(id: &str, response: &Value) -> Value {
    json!({
        "type": "control_response",
        "response": {"subtype": "success", "request_id": id, "response": response},
    })
}

fn allow(id: &str, input: &Value) -> Value {
    respond(id, &json!({"behavior": "allow", "updatedInput": input}))
}

fn mcp_answer(id: &Value, result: &Value) -> Effects {
    let request = id["request"].as_str().unwrap_or_default();
    let answer = json!({"jsonrpc": "2.0", "id": id["message"], "result": result});
    Effects::send(respond(request, &json!({"mcp_response": answer})))
}

fn mcp_server(params: &Value) -> Value {
    json!({
        "protocolVersion": params["protocolVersion"],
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
                "_meta": {"anthropic/alwaysLoad": true},
            })
        })
        .collect()
}

fn returned(id: &Value, result: Result<String, String>) -> Effects {
    let is_error = result.is_err();
    let text = result.unwrap_or_else(|reason| reason);
    let content = json!([{"type": "text", "text": text}]);
    mcp_answer(id, &json!({"content": content, "isError": is_error}))
}

fn calls_to_mino(message: &Value) -> impl Iterator<Item = String> {
    items(&message["message"]["content"])
        .filter(|block| block["name"].as_str().is_some_and(is_tool_of_mino))
        .map(|block| text(&block["id"]))
}

fn is_tool_of_mino(name: &str) -> bool {
    name.strip_prefix("mcp__")
        .and_then(|name| name.split_once("__"))
        .is_some_and(|(server, _)| server == NAMESPACE)
}

fn user_message(uuid: &str, content: &Value) -> Value {
    json!({
        "type": "user",
        "uuid": uuid,
        "message": {"role": "user", "content": content},
        "parent_tool_use_id": null,
        "session_id": "",
    })
}

fn message_content(message: &Message) -> Value {
    let (images, files): (Vec<_>, Vec<_>) =
        message.files.iter().partition(|file| file.image.is_some());
    let mut content: Vec<Value> = images
        .iter()
        .filter_map(|file| file.image.as_ref())
        .map(|image| {
            json!({
                "type": "image",
                "source": {
                    "type": "base64",
                    "media_type": image.media_type,
                    "data": image.base64,
                },
            })
        })
        .collect();
    let text = text_with_files(&message.text, files.into_iter());
    if !text.is_empty() {
        content.push(json!({"type": "text", "text": text}));
    }
    content.into()
}

fn started(message: &Value) -> Effects {
    message["session_id"]
        .as_str()
        .map_or_else(Effects::default, |id| {
            Effects::emit(Output::Started { id: id.to_owned() })
        })
}

fn titled(message: &Value) -> Effects {
    message["response"]["response"]["title"]
        .as_str()
        .filter(|title| !title.is_empty())
        .map_or_else(Effects::default, |title| {
            Effects::emit(Output::Titled {
                title: title.to_owned(),
            })
        })
}

fn text_of(block: &Value) -> Option<&str> {
    ["text", "thinking"]
        .into_iter()
        .find_map(|field| block[field].as_str())
        .filter(|text| !text.is_empty())
}

fn step_of(name: &str, input: &Value, folder: &Path) -> Step {
    let field = |field: &str| input[field].as_str().unwrap_or_default();
    let (action, target) = match name {
        "Bash" => (Action::Run, first_line(field("command"))),
        "Read" => (Action::Read, relative(field("file_path"), folder)),
        "Edit" | "Write" => (Action::Edit, relative(field("file_path"), folder)),
        "NotebookEdit" => (Action::Edit, relative(field("notebook_path"), folder)),
        "Grep" | "Glob" => (Action::Search, field("pattern").to_owned()),
        "WebSearch" => (Action::Browse, field("query").to_owned()),
        "WebFetch" => (Action::Browse, field("url").to_owned()),
        "Agent" | "Task" => (Action::Use, field("description").to_owned()),
        "Skill" => (Action::Use, field("skill").to_owned()),
        _ => (Action::Use, tool_label(name)),
    };
    Step {
        action,
        target,
        status: StepStatus::Running,
        added: 0,
        removed: 0,
        subagent: None,
        is_background: false,
    }
}

fn tool_label(name: &str) -> String {
    name.strip_prefix("mcp__")
        .map_or_else(|| name.to_owned(), |tool| tool.replacen("__", " ", 1))
}

fn detail_of(running: &Running, block: &Value, outcome: &Value) -> String {
    match running.step.action {
        Action::Run => command_detail(&running.command, &result_text(&block["content"])),
        Action::Edit => edit_detail(outcome),
        Action::Read | Action::Search | Action::Browse | Action::Use => String::new(),
    }
}

fn finish(item: &str, step: Step, status: StepStatus, detail: String) -> Output {
    let (added, removed) = match step.action {
        Action::Edit => (count_lines(&detail, '+'), count_lines(&detail, '-')),
        _ => (0, 0),
    };
    Output::Stepped {
        item: item.to_owned(),
        step: Step {
            status,
            added,
            removed,
            ..step
        },
        detail,
    }
}

fn result_text(content: &Value) -> String {
    if let Some(text) = content.as_str() {
        return text.to_owned();
    }
    let texts: Vec<&str> = items(content)
        .filter_map(|block| block["text"].as_str())
        .collect();
    texts.join("\n")
}

fn edit_detail(outcome: &Value) -> String {
    let lines: Vec<&str> = items(&outcome["structuredPatch"])
        .flat_map(|hunk| items(&hunk["lines"]))
        .filter_map(Value::as_str)
        .collect();
    if lines.is_empty() {
        return signed_lines(outcome["content"].as_str().unwrap_or_default(), '+');
    }
    lines.join("\n")
}

fn parse_question(question: &Value) -> Question {
    Question {
        text: text(&question["question"]),
        options: items(&question["options"])
            .map(|option| QuestionOption {
                label: text(&option["label"]),
                description: text(&option["description"]),
            })
            .collect(),
        is_multiple: question["multiSelect"] == true,
    }
}

fn is_pinned(model: &Value) -> bool {
    model["value"]
        .as_str()
        .is_some_and(|value| value.starts_with(PINNED_PREFIX))
}

fn parse_catalog(response: &Value) -> Catalog {
    let default = items(&response["models"]).find(|model| model["value"] == DEFAULT_MODEL);
    let models = items(&response["models"])
        .filter(|model| model["value"] != DEFAULT_MODEL && !is_pinned(model))
        .map(|model| Model {
            id: text(&model["value"]),
            name: text(&model["displayName"]),
            efforts: items(&model["supportedEffortLevels"]).map(text).collect(),
            default_effort: None,
            is_default: default
                .is_some_and(|default| default["resolvedModel"] == model["resolvedModel"]),
        })
        .collect();
    let commands = items(&response["commands"])
        .map(|command| SlashCommand {
            name: text(&command["name"]),
            description: text(&command["description"]),
        })
        .collect();
    Catalog { models, commands }
}

#[cfg(test)]
mod tests {
    use mino_proto::{Agent, ModelChoice};

    use super::*;
    use crate::daemon::agent::{AttachedFile, Image, Resume};

    fn claude(resume: Option<&str>) -> Claude {
        Claude::new(&Launch {
            choice: ModelChoice {
                agent: Agent::Claude,
                model: "opus".into(),
                effort: Some("high".into()),
            },
            folder: "/work/shop".into(),
            resume: resume.map(|id| Resume {
                id: id.into(),
                rewind: None,
            }),
        })
    }

    fn message(id: u64, text: &str) -> Message {
        Message {
            id,
            text: text.into(),
            files: Vec::new(),
            model: "opus".into(),
            effort: Some("high".into()),
        }
    }

    fn send(claude: &mut Claude, id: u64, text: &str) -> String {
        let effects = claude.accept(Input::Message(message(id, text)));
        let sent = effects.send.iter().find(|sent| sent["type"] == "user");
        sent.unwrap()["uuid"].as_str().unwrap().to_owned()
    }

    fn lifecycle(uuid: &str, state: &str) -> Value {
        json!({"type": "command_lifecycle", "command_uuid": uuid, "state": state})
    }

    fn result() -> Value {
        json!({"type": "result", "subtype": "success", "is_error": false, "result": "ok"})
    }

    fn inner(text: &str) -> Value {
        let mut inner = assistant("m1", &json!({"type": "text", "text": text}));
        inner["parent_tool_use_id"] = "t1".into();
        inner
    }

    fn task(subtype: &str, task_type: &str) -> Value {
        json!({
            "type": "system", "subtype": subtype, "task_id": "a1", "tool_use_id": "t1",
            "task_type": task_type, "subagent_type": "Explore", "description": "Read the docs",
            "prompt": "Read them", "status": "completed",
        })
    }

    fn background(types: &[&str]) -> Value {
        let tasks: Vec<Value> = types
            .iter()
            .map(|task_type| json!({"task_id": "a1", "task_type": task_type}))
            .collect();
        json!({"type": "system", "subtype": "background_tasks_changed", "tasks": tasks})
    }

    fn response_to(effects: &Effects) -> Value {
        let id = &effects.send.last().unwrap()["request_id"];
        json!({"type": "control_response", "response": {"subtype": "success", "request_id": id, "response": {}}})
    }

    fn assistant(uuid: &str, block: &Value) -> Value {
        json!({"type": "assistant", "uuid": uuid, "parent_tool_use_id": null, "message": {"content": [block]}})
    }

    #[test]
    fn only_new_sessions_ask_for_a_title() {
        let title = |effects: &Effects| {
            effects
                .send
                .iter()
                .any(|sent| sent["request"]["subtype"] == "generate_session_title")
        };
        let mut new = claude(None);
        assert!(title(&new.accept(Input::Message(message(1, "Fix it")))));
        assert!(!title(&new.accept(Input::Message(message(2, "And this")))));
        let mut resumed = claude(Some("s1"));
        assert!(!title(
            &resumed.accept(Input::Message(message(1, "Fix it")))
        ));
    }

    fn mcp(method: &str, params: &Value) -> Value {
        json!({
            "type": "control_request",
            "request_id": "r1",
            "request": {
                "subtype": "mcp_message",
                "server_name": "mino",
                "message": {"jsonrpc": "2.0", "id": 4, "method": method, "params": params},
            },
        })
    }

    fn mcp_result(effects: &Effects) -> &Value {
        let response = &effects.send[0]["response"];
        assert_eq!(response["request_id"], "r1");
        let answer = &response["response"]["mcp_response"];
        assert_eq!(answer["id"], 4);
        &answer["result"]
    }

    #[test]
    fn claude_is_offered_the_tools_of_mino() {
        let mut claude = claude(None);
        let opened = claude.open();
        assert_eq!(opened.send[0]["request"]["sdkMcpServers"], json!(["mino"]));
        let listed = claude.receive(&mcp("tools/list", &json!({})));
        assert_eq!(mcp_result(&listed)["tools"][0]["name"], "show_images");
    }

    fn call_to_mino(item: &str) -> Value {
        let params = json!({
            "name": "suggest_archive",
            "arguments": {},
            "_meta": {"claudecode/toolUseId": item},
        });
        mcp("tools/call", &params)
    }

    #[test]
    fn calls_to_the_tools_of_mino_are_answered_and_not_shown_as_steps() {
        let mut claude = claude(None);
        let used = claude.receive(&assistant(
            "m1",
            &json!({"type": "tool_use", "id": "t1", "name": "mcp__mino__suggest_archive", "input": {}}),
        ));
        assert_eq!(used.emit, [Output::Anchored { at: "m1".into() }]);
        let mut called = claude.receive(&call_to_mino("t1"));
        assert_eq!(called.send, Vec::<Value>::new());
        let Some(Output::Called { id, call }) = called.emit.pop() else {
            panic!("expected a call");
        };
        assert_eq!(call, ToolCall::SuggestArchive {});
        let result = Err("no such file".into());
        let answered = claude.accept(Input::Return { id, result });
        let result = mcp_result(&answered);
        assert_eq!(result["isError"], true);
        assert_eq!(result["content"][0]["text"], "no such file");
    }

    #[test]
    fn subagents_cannot_call_the_tools_of_mino() {
        let mut claude = claude(None);
        claude.delegated.insert("agent".into(), "a1".into());
        let mut used = assistant(
            "m1",
            &json!({"type": "tool_use", "id": "t1", "name": "mcp__mino__suggest_archive", "input": {}}),
        );
        used["parent_tool_use_id"] = "agent".into();
        assert_eq!(claude.receive(&used).emit, []);
        let called = claude.receive(&call_to_mino("t1"));
        assert_eq!(mcp_result(&called)["isError"], true);
        assert_eq!(called.emit, []);
    }

    #[test]
    fn calls_to_unknown_tools_fail() {
        let mut claude = claude(None);
        let called = claude.receive(&mcp("tools/call", &json!({"name": "nope"})));
        assert_eq!(mcp_result(&called)["isError"], true);
    }

    #[test]
    fn messages_are_read_when_claude_starts_them() {
        let mut claude = claude(Some("s1"));
        let uuid = send(&mut claude, 7, "Also this");
        assert_eq!(
            claude.receive(&lifecycle(&uuid, "queued")),
            Effects::default()
        );
        assert_eq!(
            claude.receive(&lifecycle(&uuid, "started")),
            Effects::emit(Output::Read { message: 7 })
        );
    }

    #[test]
    fn the_turn_goes_on_while_a_message_is_unread() {
        let mut claude = claude(Some("s1"));
        let first = send(&mut claude, 1, "Start");
        claude.receive(&lifecycle(&first, "started"));
        let second = send(&mut claude, 2, "Wait");
        assert_eq!(claude.receive(&result()), Effects::default());
        claude.receive(&lifecycle(&second, "started"));
        assert_eq!(claude.receive(&result()), Effects::finished(Outcome::Done));
    }

    #[test]
    fn stopping_withdraws_unread_messages_first() {
        let mut claude = claude(Some("s1"));
        let uuid = send(&mut claude, 1, "Start");
        let effects = claude.accept(Input::Stop);
        assert_eq!(
            effects.send[0]["request"]["subtype"],
            "cancel_async_message"
        );
        assert_eq!(effects.send[0]["request"]["message_uuid"], uuid);
        assert_eq!(effects.send[1]["request"]["subtype"], "interrupt");
        let ended =
            json!({"type": "result", "subtype": "error_during_execution", "is_error": true});
        assert_eq!(claude.receive(&ended), Effects::finished(Outcome::Stopped));
    }

    #[test]
    fn the_turn_goes_on_while_a_subagent_works() {
        let mut claude = claude(Some("s1"));
        let first = send(&mut claude, 1, "Start");
        claude.receive(&lifecycle(&first, "started"));
        claude.receive(&background(&["local_agent"]));
        assert_eq!(claude.receive(&result()), Effects::default());
        claude.receive(&background(&[]));
        claude.receive(&json!({"type": "system", "subtype": "init", "session_id": "s1"}));
        assert_eq!(claude.receive(&result()), Effects::finished(Outcome::Done));
    }

    #[test]
    fn background_commands_do_not_hold_the_turn() {
        let mut claude = claude(Some("s1"));
        let first = send(&mut claude, 1, "Start the server");
        claude.receive(&lifecycle(&first, "started"));
        claude.receive(&background(&["local_bash"]));
        assert_eq!(claude.receive(&result()), Effects::finished(Outcome::Done));
    }

    #[test]
    fn stopping_subagents_ends_the_turn_without_a_result() {
        let mut claude = claude(Some("s1"));
        let first = send(&mut claude, 1, "Start");
        claude.receive(&lifecycle(&first, "started"));
        claude.receive(&background(&["local_agent"]));
        claude.receive(&result());
        let stop = claude.accept(Input::Stop);
        claude.receive(&background(&[]));
        assert_eq!(
            claude.receive(&response_to(&stop)),
            Effects::finished(Outcome::Stopped)
        );
    }

    #[test]
    fn stopping_an_answer_also_stops_the_subagents_it_left() {
        let mut claude = claude(Some("s1"));
        let first = send(&mut claude, 1, "Start");
        claude.receive(&lifecycle(&first, "started"));
        claude.receive(&background(&["local_agent"]));
        let stop = claude.accept(Input::Stop);
        assert_eq!(claude.receive(&response_to(&stop)), Effects::default());
        let again = claude.receive(&result());
        assert_eq!(again.send[0]["request"]["subtype"], "interrupt");
        assert_eq!(
            claude.receive(&response_to(&again)),
            Effects::finished(Outcome::Stopped)
        );
    }

    #[test]
    fn streamed_text_and_its_final_form_share_an_item() {
        let mut claude = claude(None);
        claude.receive(&json!({"type": "stream_event", "event": {"type": "content_block_start", "content_block": {"type": "text", "text": ""}}}));
        let wrote = claude.receive(&json!({"type": "stream_event", "event": {"type": "content_block_delta", "delta": {"type": "text_delta", "text": "Do"}}}));
        let Output::Wrote { item, .. } = &wrote.emit[0] else {
            panic!("expected written text");
        };
        let said = claude.receive(&assistant("m1", &json!({"type": "text", "text": "Done"})));
        assert_eq!(
            said.emit,
            [
                Output::Said {
                    item: item.clone(),
                    text: "Done".into()
                },
                Output::Anchored { at: "m1".into() }
            ]
        );
    }

    #[test]
    fn edits_become_steps_with_their_diff() {
        let mut claude = claude(None);
        let input =
            json!({"file_path": "/work/shop/src/a.ts", "old_string": "two", "new_string": "TWO"});
        let started = claude.receive(&assistant(
            "m1",
            &json!({"type": "tool_use", "id": "t1", "name": "Edit", "input": input}),
        ));
        assert!(matches!(
            &started.emit[0],
            Output::Stepped { step, .. } if step.target == "src/a.ts" && step.status == StepStatus::Running
        ));
        let done = claude.receive(&json!({
            "type": "user",
            "message": {"content": [{"type": "tool_result", "tool_use_id": "t1", "content": "updated"}]},
            "tool_use_result": {"structuredPatch": [{"lines": [" one", "-two", "+TWO"]}]},
        }));
        let Output::Stepped { step, detail, .. } = &done.emit[0] else {
            panic!("expected a step");
        };
        assert_eq!((step.added, step.removed), (1, 1));
        assert_eq!(detail, " one\n-two\n+TWO");
    }

    #[test]
    fn failed_commands_keep_their_output() {
        let mut claude = claude(None);
        claude.receive(&assistant("m1", &json!({"type": "tool_use", "id": "t1", "name": "Bash", "input": {"command": "ls nope"}})));
        let done = claude.receive(&json!({
            "type": "user",
            "message": {"content": [{"type": "tool_result", "tool_use_id": "t1", "is_error": true, "content": "Exit code 1\nls: nope"}]},
        }));
        let Output::Stepped { step, detail, .. } = &done.emit[0] else {
            panic!("expected a step");
        };
        assert_eq!(step.status, StepStatus::Failed);
        assert_eq!(detail, "$ ls nope\nExit code 1\nls: nope");
    }

    #[test]
    fn subagent_messages_stay_out_of_the_conversation() {
        let mut claude = claude(None);
        assert_eq!(claude.receive(&inner("Searching")), Effects::default());
        claude.receive(&task("task_started", "local_agent"));
        let effects = claude.receive(&inner("Searching"));
        let [Output::Inside { subagent, output }] = effects.emit.as_slice() else {
            panic!("expected one output inside the subagent");
        };
        assert_eq!(subagent, "a1");
        assert!(matches!(&**output, Output::Said { text, .. } if text == "Searching"));
    }

    #[test]
    fn a_background_subagent_ends_with_its_notification() {
        let mut claude = claude(None);
        claude.receive(&assistant("m1", &json!({"type": "tool_use", "id": "t1", "name": "Agent", "input": {"description": "Read the docs"}})));
        let started = claude.receive(&task("task_started", "local_agent"));
        assert_eq!(
            started.emit,
            [Output::Delegated {
                item: "t1".into(),
                delegation: Delegation {
                    subagent: "a1".into(),
                    name: "Read the docs".into(),
                    role: Some("Explore".into()),
                    prompt: "Read them".into(),
                },
            }]
        );
        let launched = json!({
            "type": "user",
            "message": {"content": [{"type": "tool_result", "tool_use_id": "t1", "content": "launched"}]},
        });
        assert_eq!(claude.receive(&launched), Effects::default());
        assert_eq!(
            claude.receive(&task("task_notification", "local_agent")),
            Effects::emit(Output::Returned {
                subagent: "a1".into(),
                outcome: Outcome::Done
            })
        );
    }

    #[test]
    fn background_commands_are_not_subagents() {
        let mut claude = claude(None);
        let started = claude.receive(&task("task_started", "local_bash"));
        assert_eq!(started, Effects::default());
        let ended = claude.receive(&task("task_notification", "local_bash"));
        assert_eq!(ended, Effects::default());
    }

    fn launch_in_background(claude: &mut Claude) -> Effects {
        claude.accept(Input::Message(message(1, "Start the server")));
        claude.receive(&assistant("m1", &json!({"type": "tool_use", "id": "t1", "name": "Bash", "input": {"command": "bun dev"}})));
        claude.receive(&background(&["local_bash"]));
        claude.receive(&task("task_started", "local_bash"));
        claude.receive(&json!({
            "type": "user",
            "message": {"content": [{"type": "tool_result", "tool_use_id": "t1", "content": "running"}]},
        }))
    }

    fn step_in(effects: &Effects) -> (StepStatus, bool, &str) {
        let Output::Stepped { step, detail, .. } = &effects.emit[0] else {
            panic!("expected a step");
        };
        (step.status, step.is_background, detail)
    }

    fn told(effects: &Effects, output: &str) -> Value {
        let id = &effects.send.last().unwrap()["request_id"];
        json!({"type": "control_response", "response": {
            "subtype": "success", "request_id": id, "response": {"output": output},
        }})
    }

    #[test]
    fn a_background_command_runs_until_its_notification() {
        let mut claude = claude(Some("s1"));
        let launched = launch_in_background(&mut claude);
        assert_eq!(step_in(&launched), (StepStatus::Running, true, "$ bun dev"));
        assert_eq!(claude.background.running()[0].item.as_deref(), Some("t1"));
        claude.receive(&result());
        assert!(claude.is_busy());

        let ended = claude.receive(&task("task_notification", "local_bash"));
        assert_eq!(step_in(&ended), (StepStatus::Done, true, "$ bun dev"));
        let output = claude.receive(&told(&ended, "ready\n"));
        assert_eq!(
            step_in(&output),
            (StepStatus::Done, true, "$ bun dev\nready")
        );
        assert_eq!(
            claude.receive(&background(&[])).emit,
            [Output::Background { tasks: Vec::new() }]
        );
        assert!(!claude.is_busy());
    }

    #[test]
    fn a_finished_command_tells_why_the_next_turn_started() {
        let init = json!({"type": "system", "subtype": "init", "session_id": "s1"});
        let mut claude = claude(Some("s1"));
        launch_in_background(&mut claude);
        claude.receive(&result());
        claude.receive(&task("task_notification", "local_bash"));
        let woke = claude.receive(&init);
        assert!(matches!(
            &woke.emit[1],
            Output::Woke { by } if by.status == StepStatus::Done
        ));
        claude.receive(&result());
        assert_eq!(claude.receive(&init).emit.len(), 1);
    }

    #[test]
    fn a_lost_background_command_is_stopped() {
        let mut claude = claude(Some("s1"));
        launch_in_background(&mut claude);
        let lost = claude.receive(&background(&[]));
        assert_eq!(step_in(&lost).0, StepStatus::Stopped);
    }

    #[test]
    fn running_output_goes_to_whoever_asked() {
        let mut claude = claude(Some("s1"));
        launch_in_background(&mut claude);
        let (reply, mut replies) = mpsc::channel(1);
        let task = "a1".to_owned();
        let asked = claude.accept(Input::Peek(Peek { task, reply }));
        assert_eq!(asked.send[0]["request"]["subtype"], "get_task_output");
        claude.receive(&told(&asked, "ready"));
        assert_eq!(replies.try_recv().unwrap(), "$ bun dev\nready");
    }

    #[test]
    fn closing_stops_what_runs_in_the_background() {
        let mut claude = claude(Some("s1"));
        launch_in_background(&mut claude);
        let closed = claude.close();
        assert_eq!(
            closed.send[0]["request"],
            json!({"subtype": "stop_task", "task_id": "a1"})
        );
    }

    #[test]
    fn answers_are_keyed_by_question() {
        let mut claude = claude(None);
        let asked = claude.receive(&json!({
            "type": "control_request",
            "request_id": "r1",
            "request": {"subtype": "can_use_tool", "tool_name": "AskUserQuestion", "input": {"questions": [
                {"question": "Which size?", "header": "Size", "multiSelect": false, "options": [{"label": "Large", "description": "Fits most"}]}
            ]}},
        }));
        let Output::Asked { item, questions } = asked.emit[0].clone() else {
            panic!("expected a question");
        };
        assert_eq!(questions[0].options[0].description, "Fits most");
        let effects = claude.accept(Input::Answer(Answer {
            id: 3,
            item,
            questions,
            answers: vec!["Large".into()],
        }));
        let response = &effects.send[0]["response"]["response"];
        assert_eq!(response["behavior"], "allow");
        assert_eq!(
            response["updatedInput"]["answers"],
            json!({"Which size?": "Large"})
        );
    }

    #[test]
    fn answers_to_a_lost_question_become_a_message() {
        let mut claude = claude(Some("s1"));
        let question = Question {
            text: "Which size?".into(),
            options: Vec::new(),
            is_multiple: false,
        };
        let effects = claude.accept(Input::Answer(Answer {
            id: 3,
            item: "gone".into(),
            questions: vec![question],
            answers: vec!["Large".into()],
        }));
        assert_eq!(
            effects.send[0]["message"]["content"][0]["text"],
            "Which size? Large"
        );
    }

    #[test]
    fn model_and_effort_change_before_the_message() {
        let mut claude = claude(Some("s1"));
        let effects = claude.accept(Input::Message(Message {
            model: "sonnet".into(),
            effort: Some("low".into()),
            ..message(1, "Go on")
        }));
        assert_eq!(effects.send[0]["request"]["model"], "sonnet");
        assert_eq!(effects.send[1]["request"]["settings"]["effortLevel"], "low");
        assert_eq!(effects.send[2]["type"], "user");
    }

    #[test]
    fn images_are_embedded_and_other_files_are_listed() {
        let content = message_content(&Message {
            files: vec![
                AttachedFile {
                    path: "/up/shot.png".into(),
                    image: Some(Image {
                        media_type: "image/png".into(),
                        base64: "AAAA".into(),
                    }),
                },
                AttachedFile {
                    path: "/up/notes.txt".into(),
                    image: None,
                },
            ],
            ..message(1, "Look")
        });
        assert_eq!(content[0]["source"]["data"], "AAAA");
        assert_eq!(
            content[1]["text"],
            "Look\n\nAttached files:\n- /up/notes.txt"
        );
    }

    #[test]
    fn api_errors_end_the_turn_once() {
        let mut claude = claude(Some("s1"));
        let mut failed = assistant("m1", &json!({"type": "text", "text": "Please run /login"}));
        failed["error"] = "authentication_failed".into();
        assert_eq!(claude.receive(&failed), Effects::default());
        let ended = json!({"type": "result", "subtype": "success", "is_error": true, "result": "Please run /login"});
        assert_eq!(
            claude.receive(&ended),
            Effects::finished(Outcome::Failed {
                message: "Please run /login".into()
            })
        );
    }

    #[test]
    fn only_current_models_are_listed_and_the_default_is_marked() {
        let catalog = parse_catalog(&json!({
            "models": [
                {"value": "default", "resolvedModel": "claude-opus", "displayName": "Default"},
                {"value": "opus", "resolvedModel": "claude-opus", "displayName": "Opus", "supportedEffortLevels": ["low", "high"]},
                {"value": "haiku", "resolvedModel": "claude-haiku", "displayName": "Haiku"},
                {"value": "claude-opus-old", "resolvedModel": "claude-opus-old", "displayName": "Old Opus"}
            ],
            "commands": [{"name": "commit", "description": "Commit changes"}]
        }));
        let defaults: Vec<(&str, bool)> = catalog
            .models
            .iter()
            .map(|model| (model.id.as_str(), model.is_default))
            .collect();
        assert_eq!(defaults, [("opus", true), ("haiku", false)]);
        assert_eq!(catalog.models[0].efforts, ["low", "high"]);
        assert_eq!(catalog.commands[0].name, "commit");
    }
}
