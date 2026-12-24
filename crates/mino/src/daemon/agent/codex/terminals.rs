use std::collections::{HashMap, HashSet};

use serde_json::Value;

use mino_proto::{Step, StepStatus};

use crate::daemon::agent::{OUTPUT_MAX_BYTES, Output, RunningTask, command_detail};
use crate::daemon::unix_now_ms;

#[derive(Debug, Default)]
pub struct Terminals {
    commands: HashMap<String, Terminal>,
    stopping: HashSet<String>,
}

#[derive(Debug, Clone)]
pub struct Terminal {
    pub thread: String,
    pub process: Option<String>,
    pub command: String,
    pub step: Step,
    pub started_at_ms: u64,
    pub output: String,
}

impl Terminal {
    pub fn detail(&self) -> String {
        command_detail(&self.command, &self.output)
    }

    pub fn stepped(&self, item: &str, status: StepStatus) -> Output {
        Output::Stepped {
            item: item.to_owned(),
            step: Step {
                status,
                ..self.step.clone()
            },
            detail: self.detail(),
        }
    }
}

impl Terminals {
    pub fn start(&mut self, item: String, terminal: Terminal) {
        self.commands.insert(item, terminal);
    }

    pub fn write(&mut self, params: &Value) {
        let terminal = params["itemId"]
            .as_str()
            .and_then(|item| self.commands.get_mut(item));
        let Some((terminal, delta)) = terminal.zip(params["delta"].as_str()) else {
            return;
        };
        terminal.output.push_str(delta);
        if terminal.output.len() > 2 * OUTPUT_MAX_BYTES {
            let mut start = terminal.output.len() - OUTPUT_MAX_BYTES;
            while !terminal.output.is_char_boundary(start) {
                start += 1;
            }
            terminal.output.drain(..start);
        }
    }

    pub fn get(&self, item: &str) -> Option<&Terminal> {
        self.commands.get(item)
    }

    pub fn leave_running(&mut self, thread: &str) -> Vec<Output> {
        let mut left: Vec<(&String, &mut Terminal)> = self
            .commands
            .iter_mut()
            .filter(|(_, terminal)| terminal.thread == thread && !terminal.step.is_background)
            .collect();
        left.sort_by_key(|(_, terminal)| terminal.started_at_ms);
        left.into_iter()
            .map(|(item, terminal)| {
                terminal.step.is_background = true;
                terminal.stepped(item, StepStatus::Running)
            })
            .collect()
    }

    pub fn stop(&mut self, item: &str) {
        self.stopping.insert(item.to_owned());
    }

    pub fn stop_all(&mut self, thread: &str) {
        let items = self.commands.iter();
        let items = items.filter(|(_, terminal)| terminal.thread == thread);
        self.stopping.extend(items.map(|(item, _)| item.clone()));
    }

    pub fn end(&mut self, item: &str, output: &Value, status: StepStatus) -> Option<Ended> {
        let mut terminal = self.commands.remove(item)?;
        let status = if self.stopping.remove(item) {
            StepStatus::Stopped
        } else {
            status
        };
        if let Some(output) = output.as_str() {
            output.clone_into(&mut terminal.output);
        }
        terminal
            .step
            .is_background
            .then_some(Ended { terminal, status })
    }

    pub fn close(&mut self, thread: &str, alive: &HashSet<&str>) -> Vec<Output> {
        let closed: Vec<String> = self
            .commands
            .iter()
            .filter(|(item, terminal)| {
                terminal.thread == thread
                    && terminal.step.is_background
                    && !alive.contains(item.as_str())
            })
            .map(|(item, _)| item.clone())
            .collect();
        closed
            .into_iter()
            .filter_map(|item| {
                let terminal = self.commands.remove(&item)?;
                Some(terminal.stepped(&item, StepStatus::Stopped))
            })
            .collect()
    }

    pub fn running(&self) -> Vec<RunningTask> {
        let mut running: Vec<RunningTask> = self
            .commands
            .iter()
            .filter(|(_, terminal)| terminal.step.is_background)
            .map(|(item, terminal)| RunningTask {
                id: item.clone(),
                item: Some(item.clone()),
                title: terminal.step.target.clone(),
                started_at_ms: terminal.started_at_ms,
            })
            .collect();
        running.sort_by_key(|task| task.started_at_ms);
        running
    }
}

#[derive(Debug)]
pub struct Ended {
    pub terminal: Terminal,
    pub status: StepStatus,
}

pub fn started_at_ms(params: &Value) -> u64 {
    params["startedAtMs"].as_u64().unwrap_or_else(unix_now_ms)
}
