use std::collections::HashMap;

use serde_json::Value;

use mino_proto::{Step, StepStatus};

use crate::daemon::agent::claude::{Running, SUBAGENT_TASK};
use crate::daemon::agent::{Output, RunningTask, command_detail, items, text};
use crate::daemon::unix_now_ms;

#[derive(Debug, Default)]
pub struct Background {
    items: HashMap<String, String>,
    running: Vec<RunningTask>,
    launched: HashMap<String, Launched>,
}

#[derive(Debug, Clone)]
pub struct Launched {
    item: String,
    step: Step,
    command: String,
    subagent: Option<String>,
}

impl Background {
    pub fn started(&mut self, message: &Value) -> Option<&[RunningTask]> {
        let item = message["tool_use_id"].as_str()?;
        let id = text(&message["task_id"]);
        self.items.insert(id.clone(), item.to_owned());
        let task = self.running.iter_mut().find(|task| task.id == id)?;
        task.item = Some(item.to_owned());
        Some(&self.running)
    }

    pub fn replace(&mut self, message: &Value) -> Option<Vec<Launched>> {
        let running: Vec<RunningTask> = items(&message["tasks"])
            .filter(|task| task["task_type"] != SUBAGENT_TASK && task["ambient"] != true)
            .map(|task| self.running_task(task))
            .collect();
        if running == self.running {
            return None;
        }
        self.running = running;
        let lost: Vec<String> = self
            .launched
            .keys()
            .filter(|id| !self.running.iter().any(|task| task.id == **id))
            .cloned()
            .collect();
        Some(lost.iter().filter_map(|task| self.end(task)).collect())
    }

    pub fn running(&self) -> &[RunningTask] {
        &self.running
    }

    pub fn title(&self, task: &str) -> String {
        self.running
            .iter()
            .find(|known| known.id == task)
            .map_or_else(String::new, |known| known.title.clone())
    }

    pub fn task_of(&self, item: &str) -> Option<String> {
        self.running
            .iter()
            .find(|task| task.item.as_deref() == Some(item))
            .map(|task| task.id.clone())
    }

    pub fn launch(&mut self, task: String, launched: Launched) {
        self.launched.insert(task, launched);
    }

    pub fn launched(&self, task: &str) -> Option<&Launched> {
        self.launched.get(task)
    }

    pub fn end(&mut self, task: &str) -> Option<Launched> {
        self.launched.remove(task)
    }

    fn running_task(&self, task: &Value) -> RunningTask {
        let id = text(&task["task_id"]);
        let known = self.running.iter().find(|known| known.id == id);
        RunningTask {
            started_at_ms: known
                .map(|known| known.started_at_ms)
                .or_else(|| task["start_time"].as_u64())
                .unwrap_or_else(unix_now_ms),
            title: text(&task["description"]),
            item: self.items.get(&id).cloned(),
            id,
        }
    }
}

impl Launched {
    pub fn new(item: &str, running: Running, subagent: Option<&str>) -> Self {
        Self {
            item: item.to_owned(),
            step: Step {
                is_background: true,
                ..running.step
            },
            command: running.command,
            subagent: subagent.map(str::to_owned),
        }
    }

    pub fn running(&self) -> Output {
        self.stepped(StepStatus::Running, self.detail(""))
    }

    pub fn stepped(&self, status: StepStatus, detail: String) -> Output {
        let output = Output::Stepped {
            item: self.item.clone(),
            step: Step {
                status,
                ..self.step.clone()
            },
            detail,
        };
        match &self.subagent {
            Some(subagent) => Output::Inside {
                subagent: subagent.clone(),
                output: Box::new(output),
            },
            None => output,
        }
    }

    pub fn has_output(&self) -> bool {
        !self.command.is_empty()
    }

    pub fn detail(&self, output: &str) -> String {
        if self.has_output() {
            command_detail(&self.command, output)
        } else {
            output.to_owned()
        }
    }
}
