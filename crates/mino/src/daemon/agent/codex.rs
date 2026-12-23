use std::collections::HashMap;
use std::path::{Path, PathBuf};

use anyhow::{Context, Result, bail};
use serde_json::{Value, json};
use tokio::process::Command;

use mino_client::VERSION;
use mino_proto::{
    Action, Model, Outcome, Question, QuestionOption, SlashCommand, Step, StepStatus,
};

use crate::daemon::agent::process::{Effects, Pipes, Protocol};
use crate::daemon::agent::{
    Answer, Catalog, Input, Launch, Message, Output, Resume, answer_text, command_detail,
    count_lines, first_line, items, relative, signed_lines, text, text_with_files,
};
use crate::daemon::shell;

const INITIALIZE: &str = "initialize";
const THREAD_START: &str = "thread/start";
const THREAD_RESUME: &str = "thread/resume";
const THREAD_REVERT: &str = "thread/revert";
const TURN_START: &str = "turn/start";
const TURN_STEER: &str = "turn/steer";
const TURN_INTERRUPT: &str = "turn/interrupt";
const MODEL_LIST: &str = "model/list";
const SKILLS_LIST: &str = "skills/list";
const REQUEST_INPUT: &str = "item/tool/requestUserInput";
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
    requests: HashMap<u64, Sent>,
    next_request: u64,
    waiting: Vec<Message>,
    unread: Vec<u64>,
    questions: HashMap<String, Asked>,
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
            requests: HashMap::new(),
            next_request: 1,
            waiting: Vec::new(),
            unread: Vec::new(),
            questions: HashMap::new(),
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
        let method = match &self.resume {
            Some(resume) => {
                params["threadId"] = resume.id.as_str().into();
                THREAD_RESUME
            }
            None => THREAD_START,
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
        match self.turn.clone() {
            NativeTurn::None => Effects::finished(Outcome::Stopped),
            NativeTurn::Starting => {
                self.is_stopping = true;
                Effects::default()
            }
            NativeTurn::Running(turn) => self.interrupt(&turn),
        }
    }

    fn interrupt(&mut self, turn: &str) -> Effects {
        let params = json!({"threadId": self.thread, "turnId": turn});
        self.request(Sent::Interrupt, TURN_INTERRUPT, &params)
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
            Sent::Interrupt => Effects::default(),
        }
    }

    fn fail(&mut self, sent: Sent, error: &str) -> Effects {
        match sent {
            Sent::Steer(message) => {
                self.waiting.push(message);
                self.send_waiting()
            }
            Sent::Interrupt => Effects::default(),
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
        let outcome = match turn["status"].as_str() {
            Some("interrupted") => Outcome::Stopped,
            Some("failed") => Outcome::Failed {
                message: turn["error"]["message"]
                    .as_str()
                    .unwrap_or("codex could not finish")
                    .to_owned(),
            },
            _ if !self.waiting.is_empty() => return read.and(self.send_waiting()),
            _ if self.is_held() => return read,
            _ => Outcome::Done,
        };
        read.and(Effects::finished(outcome))
    }

    fn is_held(&self) -> bool {
        let is_steering = self
            .requests
            .values()
            .any(|sent| matches!(sent, Sent::Steer(_)));
        is_steering || !self.questions.is_empty()
    }

    fn server_request(&mut self, id: &Value, method: &str, params: &Value) -> Effects {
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

    fn is_for_this_thread(&self, params: &Value) -> bool {
        params["threadId"].as_str() == self.thread.as_deref()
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
        if !self.is_for_this_thread(params) {
            return Effects::default();
        }
        match method {
            "turn/started" => self.turn_started(&params["turn"]),
            "turn/completed" => self.turn_completed(&params["turn"]),
            "item/started" | "item/completed" => self.item(method, &params["item"]),
            "item/agentMessage/delta" => wrote(params),
            _ => Effects::default(),
        }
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

    use super::*;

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

    #[test]
    fn other_threads_are_ignored() {
        let mut codex = running();
        let other = json!({"method": "turn/completed", "params": {"threadId": "t2", "turn": {"status": "completed"}}});
        assert_eq!(codex.receive(&other), Effects::default());
    }
}
