mod meter;
mod terminals;

use std::collections::{HashMap, HashSet};
use std::path::{Path, PathBuf};

use anyhow::{Context, Result, bail};
use serde_json::{Value, json};
use tokio::process::Command;

use mino_client::VERSION;
use mino_proto::{
    Action, Model, Outcome, Question, QuestionOption, SlashCommand, Step, StepStatus,
};

use crate::daemon::agent::codex::meter::{Meter, limits_of};
use crate::daemon::agent::codex::terminals::{Ended, Terminal, Terminals, started_at_ms};
use crate::daemon::agent::process::{Effects, Pipes, Protocol};
use crate::daemon::agent::tools::{NAMESPACE, TOOLS, ToolCall, UNAVAILABLE};
use crate::daemon::agent::{
    Answer, Catalog, Delegation, Input, Launch, Message, Output, Peek, Resume, answer_text,
    command_detail, count_lines, first_line, items, relative, signed_lines, text, text_with_files,
};
use crate::daemon::shell;

const INITIALIZE: &str = "initialize";
const THREAD_START: &str = "thread/start";
const THREAD_RESUME: &str = "thread/resume";
const THREAD_REVERT: &str = "thread/revert";
const TURN_START: &str = "turn/start";
const TURN_STEER: &str = "turn/steer";
const TURN_INTERRUPT: &str = "turn/interrupt";
const TERMINALS_CLEAN: &str = "thread/backgroundTerminals/clean";
const TERMINALS_LIST: &str = "thread/backgroundTerminals/list";
const TERMINALS_TERMINATE: &str = "thread/backgroundTerminals/terminate";
const RATE_LIMITS: &str = "account/rateLimits/updated";
const MODEL_LIST: &str = "model/list";
const SKILLS_LIST: &str = "skills/list";
const REQUEST_INPUT: &str = "item/tool/requestUserInput";
const TOOL_CALL: &str = "item/tool/call";
const METHOD_NOT_FOUND: i32 = -32601;

pub async fn launch_command(launch: &Launch) -> Result<Command> {
    base_command(&launch.folder).await
}

pub async fn catalog(folder: &Path) -> Result<Catalog> {
    let mut pipes = Pipes::open(base_command(folder).await?)?;
    call(&mut pipes, INITIALIZE, &client()).await?;
    pipes.send(&json!({"method": "initialized"})).await?;
    let models = call(&mut pipes, MODEL_LIST, &json!({})).await?;
    let skills = call(&mut pipes, SKILLS_LIST, &json!({"cwds": [folder]})).await?;
    pipes.close().await;
    Ok(Catalog {
        models: parse_models(&models),
        commands: parse_skills(&skills),
    })
}

#[derive(Debug)]
pub struct Codex {
    folder: PathBuf,
    model: String,
    effort: Option<String>,
    resume: Option<Resume>,
    thread: Option<String>,
    is_ready: bool,
    is_stopping: bool,
    turn: NativeTurn,
    subagents: HashMap<String, NativeTurn>,
    held: Option<Outcome>,
    requests: HashMap<u64, Sent>,
    next_request: u64,
    waiting: Vec<Message>,
    unread: Vec<u64>,
    questions: HashMap<String, Asked>,
    terminals: Terminals,
    meter: Meter,
}

#[derive(Debug, Clone, PartialEq, Eq)]
enum NativeTurn {
    None,
    Starting,
    Running(String),
}

#[derive(Debug)]
enum Sent {
    Initialize,
    Open,
    Revert,
    Turn,
    Steer(Message),
    Interrupt,
    InterruptSubagent { thread: String },
    CleanTerminals,
    StopTerminal,
    ListTerminals { thread: String },
}

#[derive(Debug)]
enum Asked {
    Blocking { request: Value, ids: Vec<String> },
    InMessage,
}

impl Codex {
    pub fn new(launch: &Launch) -> Self {
        Self {
            folder: launch.folder.clone(),
            model: launch.choice.model.clone(),
            effort: launch.choice.effort.clone(),
            resume: launch.resume.clone(),
            thread: None,
            is_ready: false,
            is_stopping: false,
            turn: NativeTurn::None,
            subagents: HashMap::new(),
            held: None,
            requests: HashMap::new(),
            next_request: 1,
            waiting: Vec::new(),
            unread: Vec::new(),
            questions: HashMap::new(),
            terminals: Terminals::default(),
            meter: Meter::default(),
        }
    }

    fn request(&mut self, sent: Sent, method: &str, params: &Value) -> Effects {
        let id = self.next_request;
        self.next_request += 1;
        self.requests.insert(id, sent);
        Effects::send(request(id, method, params))
    }

    fn open_thread(&mut self) -> Effects {
        let mut params = json!({
            "cwd": self.folder,
            "model": self.model,
            "approvalPolicy": "never",
            "sandbox": "danger-full-access",
        });
        let method = if let Some(resume) = &self.resume {
            params["threadId"] = resume.id.as_str().into();
            THREAD_RESUME
        } else {
            params["dynamicTools"] = dynamic_tools();
            THREAD_START
        };
        self.request(Sent::Open, method, &params)
    }

    fn opened(&mut self, result: &Value) -> Effects {
        let id = result["thread"]["id"].as_str().unwrap_or_default();
        self.thread = Some(id.to_owned());
        let rewind = self.resume.take().and_then(|resume| resume.rewind);
        match rewind {
            Some(turn) => {
                let params = json!({"threadId": id, "beforeTurnId": turn});
                self.request(Sent::Revert, THREAD_REVERT, &params)
            }
            None => self.ready(),
        }
    }

    fn ready(&mut self) -> Effects {
        self.is_ready = true;
        let id = self.thread.clone().unwrap_or_default();
        Effects::emit(Output::Started { id }).and(self.send_waiting())
    }

    fn send_waiting(&mut self) -> Effects {
        if self.waiting.is_empty() || !self.is_ready {
            return Effects::default();
        }
        match self.turn.clone() {
            NativeTurn::Starting => Effects::default(),
            NativeTurn::None => self.start_turn(),
            NativeTurn::Running(turn) => std::mem::take(&mut self.waiting)
                .into_iter()
                .map(|message| self.steer(&turn, message))
                .collect(),
        }
    }

    fn start_turn(&mut self) -> Effects {
        let messages = std::mem::take(&mut self.waiting);
        let input: Vec<Value> = messages.iter().flat_map(message_input).collect();
        let params = json!({
            "threadId": self.thread,
            "input": input,
            "model": self.model,
            "effort": self.effort,
        });
        self.turn = NativeTurn::Starting;
        self.held = None;
        self.unread
            .extend(messages.iter().map(|message| message.id));
        self.request(Sent::Turn, TURN_START, &params)
    }

    fn steer(&mut self, turn: &str, message: Message) -> Effects {
        let params = json!({
            "threadId": self.thread,
            "expectedTurnId": turn,
            "input": message_input(&message),
        });
        self.request(Sent::Steer(message), TURN_STEER, &params)
    }

    fn message(&mut self, message: Message) -> Effects {
        self.model.clone_from(&message.model);
        self.effort.clone_from(&message.effort);
        self.waiting.push(message);
        self.send_waiting()
    }

    fn answer(&mut self, answer: &Answer) -> Effects {
        if let Some(Asked::Blocking { request, ids }) = self.questions.remove(&answer.item) {
            let answers: Value = ids
                .into_iter()
                .zip(&answer.answers)
                .map(|(id, answer)| (id, json!({"answers": [answer]})))
                .collect();
            return Effects::send(json!({"id": request, "result": {"answers": answers}}));
        }
        self.message(Message {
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
        self.questions.clear();
        self.requests
            .retain(|_, sent| !matches!(sent, Sent::Steer(_)));
        let main = match self.turn.clone() {
            NativeTurn::None => self.finish_after_subagents(Outcome::Stopped),
            NativeTurn::Starting => {
                self.is_stopping = true;
                Effects::default()
            }
            NativeTurn::Running(turn) => self.interrupt(&turn),
        };
        main.and(self.interrupt_subagents())
    }

    fn interrupt(&mut self, turn: &str) -> Effects {
        let params = json!({"threadId": self.thread, "turnId": turn});
        self.request(Sent::Interrupt, TURN_INTERRUPT, &params)
    }

    fn interrupt_subagent(&mut self, thread: &str, turn: &str) -> Effects {
        let params = json!({"threadId": thread, "turnId": turn});
        let thread = thread.to_owned();
        self.request(Sent::InterruptSubagent { thread }, TURN_INTERRUPT, &params)
    }

    fn stop_terminal(&mut self, item: &str) -> Effects {
        let Some(terminal) = self.terminals.get(item) else {
            return Effects::default();
        };
        let params = json!({"threadId": terminal.thread, "processId": terminal.process});
        self.terminals.stop(item);
        self.request(Sent::StopTerminal, TERMINALS_TERMINATE, &params)
    }

    fn list_terminals(&mut self, thread: &str) -> Effects {
        let params = json!({"threadId": thread});
        let thread = thread.to_owned();
        self.request(Sent::ListTerminals { thread }, TERMINALS_LIST, &params)
    }

    fn peek(&self, peek: &Peek) -> Effects {
        if let Some(terminal) = self.terminals.get(&peek.task) {
            let _ = peek.reply.try_send(terminal.detail());
        }
        Effects::default()
    }

    fn placed(&self, thread: &str, output: Output) -> Output {
        if self.thread.as_deref() == Some(thread) {
            return output;
        }
        Output::Inside {
            subagent: thread.to_owned(),
            output: Box::new(output),
        }
    }

    fn told_running(&self, thread: &str, stepped: Vec<Output>) -> Effects {
        if stepped.is_empty() {
            return Effects::default();
        }
        let stepped = stepped.into_iter();
        let mut emit: Vec<Output> = stepped.map(|output| self.placed(thread, output)).collect();
        emit.push(Output::Background {
            tasks: self.terminals.running(),
        });
        Effects::emit_all(emit)
    }

    fn watch_terminals(&mut self, method: &str, params: &Value) -> Option<Effects> {
        let thread = params["threadId"].as_str()?;
        let item = &params["item"];
        let is_command = item["type"] == "commandExecution";
        match method {
            "item/commandExecution/outputDelta" => {
                self.terminals.write(params);
                None
            }
            "item/started" if is_command => {
                let terminal = Terminal {
                    thread: thread.to_owned(),
                    process: item["processId"].as_str().map(str::to_owned),
                    command: command_line(item),
                    step: command_step(item, &self.folder),
                    started_at_ms: started_at_ms(params),
                    output: String::new(),
                };
                self.terminals.start(text(&item["id"]), terminal);
                None
            }
            "item/completed" if is_command => {
                let id = text(&item["id"]);
                let Ended { terminal, status } =
                    self.terminals
                        .end(&id, &item["aggregatedOutput"], step_status(item))?;
                Some(self.told_running(thread, vec![terminal.stepped(&id, status)]))
            }
            "turn/completed" => {
                let left = self.terminals.leave_running(thread);
                let is_in_doubt = !left.is_empty() && params["turn"]["status"] == "interrupted";
                let told = self.told_running(thread, left);
                let checked = if is_in_doubt {
                    self.list_terminals(thread)
                } else {
                    Effects::default()
                };
                Some(told.and(checked).and(self.route(method, params)))
            }
            "thread/closed" => {
                let closed = self.terminals.close(thread, &HashSet::new());
                let told = self.told_running(thread, closed);
                Some(told.and(self.route(method, params)))
            }
            _ => None,
        }
    }

    fn clean_terminals(&mut self, thread: &str) -> Effects {
        self.terminals.stop_all(thread);
        let params = json!({"threadId": thread});
        self.request(Sent::CleanTerminals, TERMINALS_CLEAN, &params)
    }

    fn interrupt_subagents(&mut self) -> Effects {
        self.subagents
            .clone()
            .into_iter()
            .filter_map(|(thread, turn)| match turn {
                NativeTurn::Running(turn) => Some((thread, turn)),
                NativeTurn::None | NativeTurn::Starting => None,
            })
            .map(|(thread, turn)| self.interrupt_subagent(&thread, &turn))
            .collect()
    }

    fn finish_after_subagents(&mut self, outcome: Outcome) -> Effects {
        if self.subagents.is_empty() {
            return Effects::finished(outcome);
        }
        self.held = Some(outcome);
        Effects::default()
    }

    fn subagent(&mut self, method: &str, params: &Value) -> Effects {
        let Some(thread) = params["threadId"].as_str() else {
            return Effects::default();
        };
        match method {
            "turn/started" => {
                let turn = text(&params["turn"]["id"]);
                self.subagents
                    .insert(thread.to_owned(), NativeTurn::Running(turn.clone()));
                if self.held == Some(Outcome::Stopped) {
                    return self.interrupt_subagent(thread, &turn);
                }
                Effects::default()
            }
            "turn/completed" => self.returned(thread, outcome_of(&params["turn"])),
            "thread/closed" if self.subagents.contains_key(thread) => {
                self.returned(thread, Outcome::Stopped)
            }
            _ => {
                let outputs = self.outputs_inside(method, params);
                let emit = outputs
                    .into_iter()
                    .map(|output| Output::Inside {
                        subagent: thread.to_owned(),
                        output: Box::new(output),
                    })
                    .collect();
                Effects {
                    send: Vec::new(),
                    emit,
                }
            }
        }
    }

    fn returned(&mut self, thread: &str, outcome: Outcome) -> Effects {
        self.subagents.remove(thread);
        let returned = Effects::emit(Output::Returned {
            subagent: thread.to_owned(),
            outcome,
        });
        if !self.subagents.is_empty() {
            return returned;
        }
        match self.held.take() {
            Some(outcome) => returned.and(Effects::finished(outcome)),
            None => returned,
        }
    }

    fn outputs_inside(&mut self, method: &str, params: &Value) -> Vec<Output> {
        let item = &params["item"];
        match (method, item["type"].as_str()) {
            ("item/agentMessage/delta", _) => wrote(params).emit,
            ("item/started", Some("subAgentActivity")) => self.spawned(item).emit,
            ("item/completed", Some("agentMessage")) => vec![Output::Said {
                item: text(&item["id"]),
                text: text(&item["text"]),
            }],
            ("item/started" | "item/completed", Some(_)) => steps_of(item, &self.folder).emit,
            _ => Vec::new(),
        }
    }

    fn spawned(&mut self, item: &Value) -> Effects {
        if item["type"] != "subAgentActivity" || item["kind"] != "started" {
            return Effects::default();
        }
        let subagent = text(&item["agentThreadId"]);
        self.subagents
            .entry(subagent.clone())
            .or_insert(NativeTurn::Starting);
        let path = text(&item["agentPath"]);
        let name = path.rsplit('/').next().unwrap_or_default();
        Effects::emit(Output::Delegated {
            item: text(&item["id"]),
            delegation: Delegation {
                subagent,
                name: name.replace('_', " "),
                role: None,
                prompt: String::new(),
            },
        })
    }

    fn respond(&mut self, id: u64, message: &Value) -> Effects {
        let Some(sent) = self.requests.remove(&id) else {
            return Effects::default();
        };
        if let Some(error) = message["error"]["message"].as_str() {
            return self.fail(sent, error);
        }
        let result = &message["result"];
        match sent {
            Sent::Initialize => {
                Effects::send(json!({"method": "initialized"})).and(self.open_thread())
            }
            Sent::Open => self.opened(result),
            Sent::Revert => self.ready(),
            Sent::Turn => self.turn_started(&result["turn"]),
            Sent::Steer(message) => {
                self.unread.push(message.id);
                Effects::default()
            }
            Sent::InterruptSubagent { thread } => self.clean_terminals(&thread),
            Sent::ListTerminals { thread } => {
                let alive: HashSet<&str> = items(&result["data"])
                    .filter_map(|terminal| terminal["itemId"].as_str())
                    .collect();
                let closed = self.terminals.close(&thread, &alive);
                self.told_running(&thread, closed)
            }
            Sent::Interrupt | Sent::CleanTerminals | Sent::StopTerminal => Effects::default(),
        }
    }

    fn fail(&mut self, sent: Sent, error: &str) -> Effects {
        match sent {
            Sent::Steer(message) => {
                self.waiting.push(message);
                self.send_waiting()
            }
            Sent::InterruptSubagent { thread } => self.clean_terminals(&thread),
            Sent::Interrupt
            | Sent::CleanTerminals
            | Sent::StopTerminal
            | Sent::ListTerminals { .. } => Effects::default(),
            Sent::Initialize | Sent::Open | Sent::Revert | Sent::Turn => {
                self.turn = NativeTurn::None;
                self.is_stopping = false;
                self.waiting.clear();
                self.unread.clear();
                Effects::finished(Outcome::Failed {
                    message: error.to_owned(),
                })
            }
        }
    }

    fn turn_started(&mut self, turn: &Value) -> Effects {
        let Some(id) = turn["id"].as_str() else {
            return Effects::default();
        };
        if self.turn == NativeTurn::Running(id.to_owned()) {
            return Effects::default();
        }
        self.turn = NativeTurn::Running(id.to_owned());
        if std::mem::take(&mut self.is_stopping) {
            return self.interrupt(id);
        }
        Effects::emit(Output::Anchored { at: id.to_owned() }).and(self.send_waiting())
    }

    fn item(&mut self, method: &str, item: &Value) -> Effects {
        if item["type"] == "userMessage" {
            return Effects::default();
        }
        let emit = self
            .unread
            .drain(..)
            .map(|message| Output::Read { message })
            .collect();
        let read = Effects {
            send: Vec::new(),
            emit,
        };
        read.and(match item["type"].as_str() {
            Some("subAgentActivity") if method == "item/started" => self.spawned(item),
            Some("agentMessage") if method == "item/completed" => self.said(item),
            Some("agentMessage" | "reasoning") | None => Effects::default(),
            Some(_) => steps_of(item, &self.folder),
        })
    }

    fn said(&mut self, item: &Value) -> Effects {
        let id = text(&item["id"]);
        let text = text(&item["text"]);
        let questions: Vec<Question> = items(&item["questions"]).map(parse_question).collect();
        let said = if text.is_empty() {
            Effects::default()
        } else {
            Effects::emit(Output::Said {
                item: id.clone(),
                text,
            })
        };
        if questions.is_empty() {
            return said;
        }
        let item = format!("{id}:questions");
        self.questions.insert(item.clone(), Asked::InMessage);
        said.and(Effects::emit(Output::Asked { item, questions }))
    }

    fn turn_completed(&mut self, turn: &Value) -> Effects {
        self.turn = NativeTurn::None;
        let read: Effects = std::mem::take(&mut self.unread)
            .into_iter()
            .map(|message| Effects::emit(Output::Read { message }))
            .collect();
        match outcome_of(turn) {
            Outcome::Done if !self.waiting.is_empty() => read.and(self.send_waiting()),
            Outcome::Done if self.is_held() => read,
            outcome @ Outcome::Failed { .. } => read.and(Effects::finished(outcome)),
            outcome => read.and(self.finish_after_subagents(outcome)),
        }
    }

    fn is_held(&self) -> bool {
        let is_steering = self
            .requests
            .values()
            .any(|sent| matches!(sent, Sent::Steer(_)));
        is_steering || !self.questions.is_empty()
    }

    fn server_request(&mut self, id: &Value, method: &str, params: &Value) -> Effects {
        if method == TOOL_CALL {
            return self.tool_call(id, params);
        }
        if method != REQUEST_INPUT {
            let message = format!("unsupported request: {method}");
            let error = json!({"code": METHOD_NOT_FOUND, "message": message});
            return Effects::send(json!({"id": id, "error": error}));
        }
        let item = text(&params["itemId"]);
        let ids = items(&params["questions"])
            .map(|question| text(&question["id"]))
            .collect();
        let request = id.clone();
        self.questions
            .insert(item.clone(), Asked::Blocking { request, ids });
        Effects::emit(Output::Asked {
            item,
            questions: items(&params["questions"]).map(parse_question).collect(),
        })
    }

    fn tool_call(&self, id: &Value, params: &Value) -> Effects {
        let name = params["tool"].as_str().unwrap_or_default();
        match ToolCall::parse(name, &params["arguments"]) {
            Some(call) if self.is_for_this_thread(params) => Effects::emit(Output::Called {
                id: id.clone(),
                call,
            }),
            _ => returned(id, Err(UNAVAILABLE.to_owned())),
        }
    }

    fn is_for_this_thread(&self, params: &Value) -> bool {
        params["threadId"].as_str() == self.thread.as_deref()
    }

    fn route(&mut self, method: &str, params: &Value) -> Effects {
        if !self.is_for_this_thread(params) {
            return self.subagent(method, params);
        }
        let metered = Effects::emit_all(self.meter.read(method, params));
        metered.and(match method {
            "turn/started" => self.turn_started(&params["turn"]),
            "turn/completed" => self.turn_completed(&params["turn"]),
            "item/started" | "item/completed" => self.item(method, &params["item"]),
            "item/agentMessage/delta" => wrote(params),
            _ => Effects::default(),
        })
    }
}

impl Protocol for Codex {
    fn open(&mut self) -> Effects {
        self.request(Sent::Initialize, INITIALIZE, &client())
    }

    fn accept(&mut self, input: Input) -> Effects {
        match input {
            Input::Message(message) => self.message(message),
            Input::Answer(answer) => self.answer(&answer),
            Input::Stop => self.stop(),
            Input::Peek(peek) => self.peek(&peek),
            Input::StopTask { task } => self.stop_terminal(&task),
            Input::Return { id, result } => returned(&id, result),
        }
    }

    fn receive(&mut self, message: &Value) -> Effects {
        let Some(method) = message["method"].as_str() else {
            return message["id"]
                .as_u64()
                .map_or_else(Effects::default, |id| self.respond(id, message));
        };
        let params = &message["params"];
        if !message["id"].is_null() {
            return self.server_request(&message["id"], method, params);
        }
        if method == RATE_LIMITS {
            let limits = limits_of(params);
            return Effects::emit(Output::Limited { limits });
        }
        self.watch_terminals(method, params)
            .unwrap_or_else(|| self.route(method, params))
    }

    fn close(&mut self) -> Effects {
        Effects::default()
    }

    fn is_busy(&self) -> bool {
        self.turn != NativeTurn::None
            || !self.subagents.is_empty()
            || !self.terminals.running().is_empty()
    }
}

async fn base_command(folder: &Path) -> Result<Command> {
    let mut cmd = shell::command("codex").await?;
    cmd.current_dir(folder).arg("app-server");
    Ok(cmd)
}

async fn call(pipes: &mut Pipes, method: &str, params: &Value) -> Result<Value> {
    const ID: u64 = 0;
    pipes
        .send(&request(ID, method, params))
        .await
        .with_context(|| format!("failed to send {method} to codex"))?;
    while let Some(mut message) = pipes.next().await? {
        if message["id"] != ID || message["method"].is_string() {
            continue;
        }
        if let Some(error) = message["error"]["message"].as_str() {
            bail!("codex refused {method}: {error}");
        }
        return Ok(message["result"].take());
    }
    bail!("codex closed before answering {method}")
}

fn request(id: u64, method: &str, params: &Value) -> Value {
    json!({"id": id, "method": method, "params": params})
}

fn returned(id: &Value, result: Result<String, String>) -> Effects {
    let is_success = result.is_ok();
    let text = result.unwrap_or_else(|reason| reason);
    let content = json!([{"type": "inputText", "text": text}]);
    let result = json!({"contentItems": content, "success": is_success});
    Effects::send(json!({"id": id, "result": result}))
}

fn dynamic_tools() -> Value {
    let tools: Vec<Value> = TOOLS
        .iter()
        .map(|tool| {
            json!({
                "type": "function",
                "name": tool.name,
                "description": tool.description,
                "inputSchema": (tool.input_schema)(),
            })
        })
        .collect();
    json!([{
        "type": "namespace",
        "name": NAMESPACE,
        "description": "Tools of Mino, the app this session runs in.",
        "tools": tools,
    }])
}

fn client() -> Value {
    json!({
        "clientInfo": {"name": "mino", "version": VERSION},
        "capabilities": {"experimentalApi": true},
    })
}

fn message_input(message: &Message) -> Vec<Value> {
    let files = message.files.iter().filter(|file| file.image.is_none());
    let text = text_with_files(&with_skill_mention(&message.text), files);
    let images = message
        .files
        .iter()
        .filter(|file| file.image.is_some())
        .map(|file| json!({"type": "localImage", "path": file.path}));
    let text = (!text.is_empty()).then(|| json!({"type": "text", "text": text}));
    text.into_iter().chain(images).collect()
}

fn with_skill_mention(text: &str) -> String {
    let Some(rest) = text.strip_prefix('/') else {
        return text.to_owned();
    };
    let name = rest.split_whitespace().next().unwrap_or_default();
    let is_name = !name.is_empty()
        && name
            .chars()
            .all(|letter| letter.is_alphanumeric() || "-_:".contains(letter));
    if is_name {
        format!("${rest}")
    } else {
        text.to_owned()
    }
}

fn outcome_of(turn: &Value) -> Outcome {
    match turn["status"].as_str() {
        Some("interrupted") => Outcome::Stopped,
        Some("failed") => Outcome::Failed {
            message: turn["error"]["message"]
                .as_str()
                .unwrap_or("codex could not finish")
                .to_owned(),
        },
        _ => Outcome::Done,
    }
}

fn wrote(params: &Value) -> Effects {
    Effects::emit(Output::Wrote {
        item: text(&params["itemId"]),
        text: text(&params["delta"]),
    })
}

fn steps_of(item: &Value, folder: &Path) -> Effects {
    let id = item["id"].as_str().unwrap_or_default();
    let status = step_status(item);
    let stepped = |action: Action, target: String, detail: String| {
        let (added, removed) = match action {
            Action::Edit => (count_lines(&detail, '+'), count_lines(&detail, '-')),
            _ => (0, 0),
        };
        Output::Stepped {
            item: format!("{id}:{target}"),
            step: Step {
                action,
                target,
                status,
                added,
                removed,
                subagent: None,
                is_background: false,
            },
            detail,
        }
    };
    let emit = match item["type"].as_str() {
        Some("commandExecution") => {
            let step = command_step(item, folder);
            vec![Output::Stepped {
                item: id.to_owned(),
                step: Step { status, ..step },
                detail: command_detail(&command_line(item), &text(&item["aggregatedOutput"])),
            }]
        }
        Some("fileChange") => items(&item["changes"])
            .map(|change| {
                let path = relative(&text(&change["path"]), folder);
                stepped(Action::Edit, path, change_diff(change))
            })
            .collect(),
        Some("webSearch") => vec![stepped(Action::Browse, text(&item["query"]), String::new())],
        Some("imageView") => vec![stepped(
            Action::Read,
            relative(&text(&item["path"]), folder),
            String::new(),
        )],
        Some("mcpToolCall") => {
            let tool = format!("{} {}", text(&item["server"]), text(&item["tool"]));
            vec![stepped(Action::Use, tool, String::new())]
        }
        Some("collabAgentToolCall") => vec![stepped(Action::Use, "agent".into(), String::new())],
        _ => Vec::new(),
    };
    Effects {
        send: Vec::new(),
        emit,
    }
}

fn step_status(item: &Value) -> StepStatus {
    match item["status"].as_str() {
        Some("inProgress") => StepStatus::Running,
        Some("failed" | "declined") => StepStatus::Failed,
        _ if item["exitCode"].as_i64().is_some_and(|code| code != 0) => StepStatus::Failed,
        _ => StepStatus::Done,
    }
}

fn command_line(item: &Value) -> String {
    let actions: Vec<&str> = items(&item["commandActions"])
        .filter_map(|action| action["command"].as_str())
        .collect();
    if actions.is_empty() {
        return text(&item["command"]);
    }
    actions.join(" && ")
}

fn command_step(item: &Value, folder: &Path) -> Step {
    let actions: Vec<&Value> = items(&item["commandActions"]).collect();
    let all = |kinds: &[&str]| {
        !actions.is_empty()
            && actions
                .iter()
                .all(|action| kinds.iter().any(|kind| action["type"] == *kind))
    };
    let paths = || {
        let paths: Vec<String> = actions
            .iter()
            .filter_map(|action| action["path"].as_str())
            .map(|path| relative(path, folder))
            .collect();
        paths.join(", ")
    };
    let queries = || {
        let queries: Vec<&str> = actions
            .iter()
            .filter_map(|action| {
                ["query", "path", "command"]
                    .iter()
                    .find_map(|key| action[*key].as_str())
            })
            .collect();
        queries.join(", ")
    };
    let (action, target) = if all(&["read"]) {
        (Action::Read, paths())
    } else if all(&["search", "listFiles"]) {
        (Action::Search, queries())
    } else {
        (Action::Run, first_line(&command_line(item)))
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

fn change_diff(change: &Value) -> String {
    let diff = change["diff"].as_str().unwrap_or_default();
    match change["kind"]["type"].as_str() {
        Some("add") => signed_lines(diff, '+'),
        Some("delete") => signed_lines(diff, '-'),
        _ => diff.to_owned(),
    }
}

fn parse_question(question: &Value) -> Question {
    let title = ["question", "title"]
        .into_iter()
        .find_map(|field| question[field].as_str())
        .unwrap_or_default();
    Question {
        text: title.to_owned(),
        options: items(&question["options"])
            .map(|option| match option.as_str() {
                Some(label) => QuestionOption {
                    label: label.to_owned(),
                    description: String::new(),
                },
                None => QuestionOption {
                    label: text(&option["label"]),
                    description: text(&option["description"]),
                },
            })
            .collect(),
        is_multiple: false,
    }
}

fn parse_models(result: &Value) -> Vec<Model> {
    items(&result["data"])
        .filter(|model| model["hidden"] != true)
        .map(|model| Model {
            id: text(&model["model"]),
            name: text(&model["displayName"]),
            efforts: items(&model["supportedReasoningEfforts"])
                .map(|effort| text(&effort["reasoningEffort"]))
                .collect(),
            default_effort: model["defaultReasoningEffort"].as_str().map(str::to_owned),
            is_default: model["isDefault"] == true,
        })
        .collect()
}

fn parse_skills(result: &Value) -> Vec<SlashCommand> {
    items(&result["data"])
        .flat_map(|entry| items(&entry["skills"]))
        .filter(|skill| skill["enabled"] != false)
        .filter_map(|skill| {
            Some(SlashCommand {
                name: skill["name"].as_str()?.to_owned(),
                description: ["shortDescription", "description"]
                    .into_iter()
                    .find_map(|field| skill[field].as_str())
                    .unwrap_or_default()
                    .to_owned(),
            })
        })
        .collect()
}

#[cfg(test)]
mod tests {
    use mino_proto::{Agent, ModelChoice};
    use tokio::sync::mpsc;

    use super::*;
    use crate::daemon::agent::RunningTask;

    const THREAD: &str = "t1";

    fn codex(resume: Option<Resume>) -> Codex {
        Codex::new(&Launch {
            choice: ModelChoice {
                agent: Agent::Codex,
                model: "gpt".into(),
                effort: Some("high".into()),
            },
            folder: "/work/shop".into(),
            resume,
        })
    }

    fn message(id: u64, text: &str) -> Message {
        Message {
            id,
            text: text.into(),
            files: Vec::new(),
            model: "gpt".into(),
            effort: Some("high".into()),
        }
    }

    fn reply(codex: &mut Codex, to: &Effects, result: &Value) -> Effects {
        let id = to.send.last().unwrap()["id"].clone();
        codex.receive(&json!({"id": id, "result": result}))
    }

    fn opened() -> Codex {
        let mut codex = codex(None);
        let initialize = codex.open();
        let start = reply(&mut codex, &initialize, &json!({}));
        assert_eq!(start.send[1]["method"], THREAD_START);
        let ready = reply(&mut codex, &start, &json!({"thread": {"id": THREAD}}));
        assert_eq!(ready.emit, [Output::Started { id: THREAD.into() }]);
        codex
    }

    fn running() -> Codex {
        let mut codex = opened();
        let start = codex.accept(Input::Message(message(1, "Start")));
        assert_eq!(start.send[0]["method"], TURN_START);
        let started = reply(&mut codex, &start, &json!({"turn": {"id": "n1"}}));
        assert_eq!(started.emit, [Output::Anchored { at: "n1".into() }]);
        codex.receive(&event(
            "item/started",
            &json!({"item": {"type": "reasoning"}}),
        ));
        codex
    }

    fn event(method: &str, params: &Value) -> Value {
        let mut params = params.clone();
        params["threadId"] = THREAD.into();
        json!({"method": method, "params": params})
    }

    fn completed(status: &str) -> Value {
        event(
            "turn/completed",
            &json!({"turn": {"id": "n1", "status": status}}),
        )
    }

    #[test]
    fn messages_wait_until_the_thread_is_open() {
        let mut codex = codex(None);
        let initialize = codex.open();
        assert_eq!(
            codex.accept(Input::Message(message(1, "Start"))),
            Effects::default()
        );
        let start = reply(&mut codex, &initialize, &json!({}));
        let ready = reply(&mut codex, &start, &json!({"thread": {"id": THREAD}}));
        assert_eq!(ready.send[0]["method"], TURN_START);
        assert_eq!(ready.send[0]["params"]["input"][0]["text"], "Start");
    }

    #[test]
    fn new_threads_get_the_tools_of_mino() {
        let mut codex = codex(None);
        let initialize = codex.open();
        let start = reply(&mut codex, &initialize, &json!({}));
        let offered = &start.send[1]["params"]["dynamicTools"][0];
        assert_eq!(offered["name"], "mino");
        assert_eq!(offered["tools"][0]["name"], "show_images");
    }

    #[test]
    fn calls_to_the_tools_of_mino_are_answered() {
        let mut codex = running();
        let mut request = event(
            TOOL_CALL,
            &json!({"namespace": "mino", "tool": "suggest_archive", "arguments": {}}),
        );
        request["id"] = 9.into();
        let called = codex.receive(&request);
        let (id, call) = (json!(9), ToolCall::SuggestArchive {});
        let id_of_call = id.clone();
        assert_eq!(called, Effects::emit(Output::Called { id, call }));
        let result = Ok("Suggested.".into());
        let answered = codex.accept(Input::Return {
            id: id_of_call,
            result,
        });
        assert_eq!(answered.send[0]["id"], 9);
        assert_eq!(answered.send[0]["result"]["success"], true);
    }

    #[test]
    fn subagents_cannot_call_the_tools_of_mino() {
        let mut codex = running();
        let called = codex.receive(&json!({
            "id": 9,
            "method": TOOL_CALL,
            "params": {"threadId": "child", "tool": "suggest_archive", "arguments": {}},
        }));
        assert_eq!(called.send[0]["result"]["success"], false);
        assert_eq!(called.emit, []);
    }

    #[test]
    fn undone_turns_are_reverted_before_anything_else() {
        let mut codex = codex(Some(Resume {
            id: THREAD.into(),
            rewind: Some("n2".into()),
        }));
        let initialize = codex.open();
        codex.accept(Input::Message(message(1, "Again")));
        let resume = reply(&mut codex, &initialize, &json!({}));
        assert_eq!(resume.send[1]["method"], THREAD_RESUME);
        let revert = reply(&mut codex, &resume, &json!({"thread": {"id": THREAD}}));
        assert_eq!(revert.send[0]["method"], THREAD_REVERT);
        assert_eq!(revert.send[0]["params"]["beforeTurnId"], "n2");
        let ready = reply(&mut codex, &revert, &json!({}));
        assert_eq!(ready.send[0]["method"], TURN_START);
    }

    #[test]
    fn later_messages_join_the_running_turn() {
        let mut codex = running();
        let steer = codex.accept(Input::Message(message(2, "Also this")));
        assert_eq!(steer.send[0]["method"], TURN_STEER);
        assert_eq!(steer.send[0]["params"]["expectedTurnId"], "n1");
        reply(&mut codex, &steer, &json!({"turnId": "n1"}));
        let next = event(
            "item/started",
            &json!({"item": {"type": "agentMessage", "id": "a"}}),
        );
        assert_eq!(codex.receive(&next).emit, [Output::Read { message: 2 }]);
    }

    #[test]
    fn messages_that_miss_the_turn_start_the_next_one() {
        let mut codex = running();
        let steer = codex.accept(Input::Message(message(2, "Too late")));
        assert_eq!(codex.receive(&completed("completed")), Effects::default());
        let id = steer.send[0]["id"].clone();
        let retry = codex.receive(&json!({"id": id, "error": {"message": "no active turn"}}));
        assert_eq!(retry.send[0]["method"], TURN_START);
    }

    #[test]
    fn interrupted_turns_are_stopped() {
        let mut codex = running();
        let effects = codex.accept(Input::Stop);
        assert_eq!(effects.send[0]["method"], TURN_INTERRUPT);
        assert_eq!(
            codex.receive(&completed("interrupted")),
            Effects::finished(Outcome::Stopped)
        );
    }

    #[test]
    fn stopping_a_starting_turn_interrupts_it_once_it_runs() {
        let mut codex = opened();
        let start = codex.accept(Input::Message(message(1, "Start")));
        assert_eq!(codex.accept(Input::Stop), Effects::default());
        let started = reply(&mut codex, &start, &json!({"turn": {"id": "n1"}}));
        assert_eq!(started.send[0]["method"], TURN_INTERRUPT);
    }

    #[test]
    fn questions_hold_the_turn_until_they_are_answered() {
        let mut codex = running();
        let asked = codex.receive(&event(
            "item/completed",
            &json!({"item": {"type": "agentMessage", "id": "a", "text": "", "delivery": "async",
                "questions": [{"title": "Which size?", "options": ["Small", "Large"]}]}}),
        ));
        let Output::Asked { item, questions } = asked.emit[0].clone() else {
            panic!("expected a question");
        };
        assert_eq!(questions[0].options[1].label, "Large");
        assert_eq!(codex.receive(&completed("completed")), Effects::default());
        let answered = codex.accept(Input::Answer(Answer {
            id: 3,
            item,
            questions,
            answers: vec!["Large".into()],
        }));
        assert_eq!(answered.send[0]["method"], TURN_START);
        assert_eq!(
            answered.send[0]["params"]["input"][0]["text"],
            "Which size? Large"
        );
    }

    fn command_event(method: &str, status: &str) -> Value {
        event(
            method,
            &json!({"startedAtMs": 5, "item": {"type": "commandExecution", "id": "c", "status": status,
                "processId": "77", "command": "/bin/zsh -lc 'bun dev'", "commandActions": [{"type": "unknown", "command": "bun dev"}]}}),
        )
    }

    fn with_terminal(status: &str) -> (Codex, Effects) {
        let mut codex = running();
        codex.receive(&command_event("item/started", "inProgress"));
        let ended = codex.receive(&completed(status));
        (codex, ended)
    }

    fn step_in(effects: &Effects) -> (StepStatus, bool, &str) {
        let Output::Stepped { step, detail, .. } = &effects.emit[0] else {
            panic!("expected a step");
        };
        (step.status, step.is_background, detail)
    }

    #[test]
    fn commands_that_outlive_the_turn_run_in_the_background() {
        let (mut codex, ended) = with_terminal("completed");
        assert_eq!(step_in(&ended), (StepStatus::Running, true, "$ bun dev"));
        assert_eq!(
            ended.emit[1],
            Output::Background {
                tasks: vec![RunningTask {
                    id: "c".into(),
                    item: Some("c".into()),
                    title: "bun dev".into(),
                    started_at_ms: 5,
                }]
            }
        );
        assert!(codex.is_busy());
        codex.receive(&event(
            "item/commandExecution/outputDelta",
            &json!({"itemId": "c", "delta": "ready\n"}),
        ));
        let (reply, mut replies) = mpsc::channel(1);
        let task = "c".to_owned();
        codex.accept(Input::Peek(Peek { task, reply }));
        assert_eq!(replies.try_recv().unwrap(), "$ bun dev\nready");
        let done = codex.receive(&command_event("item/completed", "completed"));
        assert_eq!(step_in(&done), (StepStatus::Done, true, "$ bun dev\nready"));
        assert!(!codex.is_busy());
    }

    #[test]
    fn a_terminated_command_is_stopped_and_not_failed() {
        let (mut codex, _) = with_terminal("completed");
        let task = "c".to_owned();
        let stop = codex.accept(Input::StopTask { task });
        assert_eq!(stop.send[0]["method"], TERMINALS_TERMINATE);
        assert_eq!(stop.send[0]["params"]["processId"], "77");
        let ended = codex.receive(&command_event("item/completed", "failed"));
        assert_eq!(step_in(&ended).0, StepStatus::Stopped);
    }

    #[test]
    fn commands_lost_to_an_interruption_are_stopped() {
        for (left, is_alive) in [(json!([]), false), (json!([{"itemId": "c"}]), true)] {
            let (mut codex, ended) = with_terminal("interrupted");
            assert_eq!(ended.send[0]["method"], TERMINALS_LIST);
            let listed = reply(&mut codex, &ended, &json!({"data": left}));
            assert_eq!(listed.emit.is_empty(), is_alive);
            assert_eq!(codex.is_busy(), is_alive);
        }
    }

    #[test]
    fn file_changes_become_one_step_per_file() {
        let item = json!({"type": "fileChange", "id": "f", "status": "completed", "changes": [
            {"path": "/work/shop/new.txt", "kind": {"type": "add"}, "diff": "hi\nthere\n"},
            {"path": "/work/shop/a.ts", "kind": {"type": "update"}, "diff": "@@ -1 +1 @@\n-one\n+two"}
        ]});
        let steps: Vec<(String, u32, u32)> = steps_of(&item, Path::new("/work/shop"))
            .emit
            .into_iter()
            .filter_map(|output| match output {
                Output::Stepped { step, .. } => Some((step.target, step.added, step.removed)),
                _ => None,
            })
            .collect();
        assert_eq!(steps, [("new.txt".into(), 2, 0), ("a.ts".into(), 1, 1)]);
    }

    #[test]
    fn plain_reads_are_not_shown_as_commands() {
        let item = json!({"type": "commandExecution", "id": "c", "status": "completed", "exitCode": 0,
            "command": "/bin/zsh -lc 'cat a.ts'",
            "commandActions": [{"type": "read", "command": "cat a.ts", "path": "/work/shop/a.ts"}]});
        let step = command_step(&item, Path::new("/work/shop"));
        assert_eq!((step.action, step.target.as_str()), (Action::Read, "a.ts"));
    }

    #[test]
    fn listing_the_folder_itself_is_shown_by_its_command() {
        let item = json!({"type": "commandExecution", "id": "c", "status": "completed", "exitCode": 0,
            "command": "/bin/zsh -lc ls",
            "commandActions": [{"type": "listFiles", "command": "ls", "path": null}]});
        let step = command_step(&item, Path::new("/work/shop"));
        assert_eq!((step.action, step.target.as_str()), (Action::Search, "ls"));
    }

    #[test]
    fn slash_commands_become_skill_mentions() {
        assert_eq!(with_skill_mention("/commit now"), "$commit now");
        assert_eq!(with_skill_mention("/usr/bin is full"), "/usr/bin is full");
        assert_eq!(with_skill_mention("Fix it"), "Fix it");
    }

    fn subagent_event(method: &str) -> Value {
        json!({"method": method, "params": {"threadId": "t2", "turn": {"id": "c1", "status": "completed"}}})
    }

    fn with_subagent() -> Codex {
        let mut codex = running();
        let spawned = codex.receive(&event(
            "item/started",
            &json!({"item": {"type": "subAgentActivity", "id": "a", "kind": "started", "agentThreadId": "t2", "agentPath": "/root/read_docs"}}),
        ));
        assert!(matches!(
            spawned.emit.as_slice(),
            [Output::Delegated { delegation, .. }] if delegation.name == "read docs"
        ));
        codex
    }

    fn returned() -> Output {
        Output::Returned {
            subagent: "t2".into(),
            outcome: Outcome::Done,
        }
    }

    #[test]
    fn work_of_a_subagent_is_kept_apart() {
        let mut codex = with_subagent();
        let said = codex.receive(&json!({"method": "item/completed", "params": {
            "threadId": "t2", "item": {"type": "agentMessage", "id": "m", "text": "Read them"}
        }}));
        assert_eq!(
            said.emit,
            [Output::Inside {
                subagent: "t2".into(),
                output: Box::new(Output::Said {
                    item: "m".into(),
                    text: "Read them".into()
                }),
            }]
        );
    }

    #[test]
    fn subagents_do_not_end_the_turn_of_the_main_agent() {
        let mut codex = with_subagent();
        codex.receive(&subagent_event("turn/started"));
        assert_eq!(
            codex.receive(&subagent_event("turn/completed")).emit,
            [returned()]
        );
        assert_eq!(
            codex.receive(&completed("completed")),
            Effects::finished(Outcome::Done)
        );
    }

    #[test]
    fn the_turn_goes_on_while_a_subagent_works() {
        let mut codex = with_subagent();
        assert_eq!(codex.receive(&completed("completed")), Effects::default());
        codex.receive(&subagent_event("turn/started"));
        assert_eq!(
            codex.receive(&subagent_event("turn/completed")).emit,
            [
                returned(),
                Output::Finished {
                    outcome: Outcome::Done
                }
            ]
        );
    }

    #[test]
    fn messages_reach_the_main_agent_while_a_subagent_works() {
        let mut codex = with_subagent();
        codex.receive(&subagent_event("turn/started"));
        codex.receive(&completed("completed"));
        let start = codex.accept(Input::Message(message(2, "Meanwhile")));
        assert_eq!(start.send[0]["method"], TURN_START);
        assert_eq!(
            codex.receive(&subagent_event("turn/completed")).emit,
            [returned()]
        );
    }

    #[test]
    fn stopping_interrupts_the_main_agent_and_its_subagents() {
        let mut codex = with_subagent();
        codex.receive(&subagent_event("turn/started"));
        let stop = codex.accept(Input::Stop);
        let threads: Vec<&Value> = stop
            .send
            .iter()
            .map(|sent| &sent["params"]["threadId"])
            .collect();
        assert_eq!(threads, [THREAD, "t2"]);
        let clean = reply(&mut codex, &stop, &json!({}));
        assert_eq!(clean.send[0]["method"], TERMINALS_CLEAN);
        assert_eq!(clean.send[0]["params"]["threadId"], "t2");
        assert_eq!(codex.receive(&completed("interrupted")), Effects::default());
        assert_eq!(
            codex.receive(&subagent_event("turn/completed")).emit,
            [
                returned(),
                Output::Finished {
                    outcome: Outcome::Stopped
                }
            ]
        );
    }

    #[test]
    fn a_subagent_that_starts_after_the_stop_is_interrupted() {
        let mut codex = with_subagent();
        codex.receive(&completed("completed"));
        assert_eq!(codex.accept(Input::Stop), Effects::default());
        let late = codex.receive(&subagent_event("turn/started"));
        assert_eq!(late.send[0]["method"], TURN_INTERRUPT);
        assert_eq!(late.send[0]["params"]["threadId"], "t2");
    }
}
