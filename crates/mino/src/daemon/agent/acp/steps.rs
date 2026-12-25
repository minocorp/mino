use std::collections::HashMap;
use std::path::Path;

use serde_json::Value;

use mino_proto::{Action, Step, StepStatus};

use crate::daemon::agent::acp::diff::line_diff;
use crate::daemon::agent::{Output, command_detail, count_lines, first_line, items, relative};

#[derive(Debug, Default)]
pub struct Steps {
    known: HashMap<String, ToolState>,
}

#[derive(Debug, Default)]
struct ToolState {
    name: String,
    kind: String,
    title: String,
    location: String,
    command: String,
    detail: String,
    added: u32,
    removed: u32,
}

impl Steps {
    pub fn apply(
        &mut self,
        update: &Value,
        folder: &Path,
        is_suppressed: impl Fn(&str) -> bool,
    ) -> Option<Output> {
        let id = update["toolCallId"].as_str()?;
        if update["name"].as_str().is_some_and(&is_suppressed) {
            self.known.remove(id);
            return None;
        }
        if let Some(existing) = self.known.get(id)
            && is_suppressed(&existing.name)
        {
            self.known.remove(id);
            return None;
        }
        if update["sessionUpdate"] == "tool_call_update"
            && !self.known.contains_key(id)
            && is_nameless_update(update)
        {
            return None;
        }
        let state = self.known.entry(id.to_owned()).or_default();
        merge(state, update);
        let action = action_of(&state.kind, &state.name);
        let status = status_of(update, action);
        let target = target_of(state, action, folder);
        let detail = detail_of(state, update, action);
        if !detail.is_empty() {
            state.detail = detail;
        }
        if action == Action::Edit {
            state.added = count_lines(&state.detail, '+');
            state.removed = count_lines(&state.detail, '-');
        }
        let step = Step {
            action,
            target,
            status,
            added: state.added,
            removed: state.removed,
            subagent: None,
            is_background: false,
        };
        let detail = state.detail.clone();
        if status != StepStatus::Running {
            self.known.remove(id);
        }
        Some(Output::Stepped {
            item: id.to_owned(),
            step,
            detail,
        })
    }
}

fn is_nameless_update(update: &Value) -> bool {
    update["name"].as_str().is_none_or(str::is_empty)
        && update["kind"].as_str().is_none_or(str::is_empty)
        && update["title"].as_str().is_none_or(str::is_empty)
}

fn merge(state: &mut ToolState, update: &Value) {
    if let Some(name) = update["name"].as_str().filter(|s| !s.is_empty()) {
        name.clone_into(&mut state.name);
    }
    if let Some(kind) = update["kind"].as_str().filter(|s| !s.is_empty()) {
        kind.clone_into(&mut state.kind);
    }
    if let Some(title) = update["title"].as_str().filter(|s| !s.is_empty()) {
        title.clone_into(&mut state.title);
    }
    if let Some(path) = location_of(update) {
        path.clone_into(&mut state.location);
    }
    if let Some(cmd) = command_of(update) {
        cmd.clone_into(&mut state.command);
    }
}

fn action_of(kind: &str, name: &str) -> Action {
    match kind {
        "execute" => Action::Run,
        "read" => Action::Read,
        "edit" | "delete" | "move" => Action::Edit,
        "search" => Action::Search,
        "fetch" => Action::Browse,
        _ => match name {
            "run_command" => Action::Run,
            "read_file" => Action::Read,
            "edit_file" | "write_file" | "write_to_file" => Action::Edit,
            "search_web" => Action::Browse,
            _ => Action::Use,
        },
    }
}

fn status_of(update: &Value, action: Action) -> StepStatus {
    match update["status"].as_str() {
        Some("failed") => StepStatus::Failed,
        Some("cancelled") => StepStatus::Stopped,
        Some("completed") => {
            if action == Action::Run
                && update["rawOutput"]["exit_code"]
                    .as_i64()
                    .is_some_and(|code| code != 0)
            {
                StepStatus::Failed
            } else {
                StepStatus::Done
            }
        }
        _ => StepStatus::Running,
    }
}

fn location_of(update: &Value) -> Option<&str> {
    items(&update["locations"])
        .find_map(|loc| loc["path"].as_str())
        .or_else(|| {
            items(&update["content"])
                .find(|entry| entry["type"] == "diff")
                .and_then(|entry| entry["path"].as_str())
        })
        .or_else(|| {
            ["Path", "path", "file_path"]
                .into_iter()
                .find_map(|key| update["rawInput"][key].as_str())
        })
        .filter(|path| !path.is_empty())
}

fn command_of(update: &Value) -> Option<&str> {
    ["CommandLine", "command"]
        .into_iter()
        .find_map(|key| update["rawInput"][key].as_str())
        .filter(|cmd| !cmd.is_empty())
}

fn target_of(state: &ToolState, action: Action, folder: &Path) -> String {
    match action {
        Action::Run => {
            let line = if state.command.is_empty() {
                &state.title
            } else {
                &state.command
            };
            first_line(line)
        }
        Action::Edit | Action::Read if !state.location.is_empty() => {
            relative(&state.location, folder)
        }
        _ => {
            if state.title.is_empty() {
                state.name.clone()
            } else {
                first_line(&state.title)
            }
        }
    }
}

fn detail_of(state: &ToolState, update: &Value, action: Action) -> String {
    match action {
        Action::Edit => diff_content(update),
        Action::Run => {
            let output = command_output(update);
            if output.is_empty() && state.command.is_empty() {
                return String::new();
            }
            let cmd = if state.command.is_empty() {
                &state.title
            } else {
                &state.command
            };
            command_detail(cmd, &output)
        }
        Action::Read | Action::Search | Action::Browse | Action::Use => String::new(),
    }
}

fn diff_content(update: &Value) -> String {
    let diffs: Vec<String> = items(&update["content"])
        .filter(|entry| entry["type"] == "diff")
        .filter_map(|entry| {
            let new_text = entry["newText"].as_str()?;
            let old_text = entry["oldText"].as_str();
            let rendered = line_diff(old_text, new_text);
            (!rendered.is_empty()).then_some(rendered)
        })
        .collect();
    diffs.join("\n")
}

fn command_output(update: &Value) -> String {
    if let Some(raw) = update["rawOutput"]["output"].as_str() {
        return clean_command_output(raw).to_owned();
    }
    if let Some(raw) = update["rawOutput"].as_str() {
        return clean_command_output(raw).to_owned();
    }
    let parts: Vec<&str> = items(&update["content"])
        .filter_map(|entry| {
            entry["content"]["text"]
                .as_str()
                .or_else(|| entry["text"].as_str())
        })
        .map(clean_command_output)
        .collect();
    parts.join("\n")
}

fn clean_command_output(raw: &str) -> &str {
    const MARKER: &str = "\n\nCommand output:\n";
    if raw.starts_with("Command exited with code ")
        && let Some((_, rest)) = raw.split_once(MARKER)
    {
        return rest;
    }
    raw
}

#[cfg(test)]
mod tests {
    use serde_json::json;

    use super::*;

    #[test]
    fn edit_tool_computes_relative_path_and_line_diff() {
        let mut steps = Steps::default();
        let update = json!({
            "sessionUpdate": "tool_call_update",
            "toolCallId": "c1",
            "name": "edit_file",
            "kind": "edit",
            "status": "completed",
            "title": "File ../../../work/app/src/main.rs",
            "locations": [{"path": "/work/app/src/main.rs"}],
            "content": [{
                "type": "diff",
                "path": "/work/app/src/main.rs",
                "oldText": "a\nb\n",
                "newText": "a\nc\n",
            }],
        });
        let Output::Stepped { step, detail, .. } = steps
            .apply(&update, Path::new("/work/app"), |_| false)
            .unwrap()
        else {
            panic!("expected step");
        };
        assert_eq!(step.action, Action::Edit);
        assert_eq!(step.target, "src/main.rs");
        assert_eq!(step.status, StepStatus::Done);
        assert_eq!(step.added, 1);
        assert_eq!(step.removed, 1);
        assert!(detail.contains("-b"));
        assert!(detail.contains("+c"));
    }

    #[test]
    fn run_command_cleans_exit_wrapper_and_detects_failure() {
        let mut steps = Steps::default();
        let update = json!({
            "sessionUpdate": "tool_call_update",
            "toolCallId": "c2",
            "name": "run_command",
            "kind": "execute",
            "status": "completed",
            "title": "cargo test",
            "rawInput": {"CommandLine": "cargo test"},
            "rawOutput": {
                "output": "Command exited with code 1.\n\nCommand output:\nfailed\r\n",
                "exit_code": 1,
            },
        });
        let Output::Stepped { step, detail, .. } =
            steps.apply(&update, Path::new("/work"), |_| false).unwrap()
        else {
            panic!("expected step");
        };
        assert_eq!(step.action, Action::Run);
        assert_eq!(step.status, StepStatus::Failed);
        assert_eq!(detail, "$ cargo test\nfailed");
    }

    #[test]
    fn suppressed_tools_produce_no_step() {
        let mut steps = Steps::default();
        let update = json!({
            "sessionUpdate": "tool_call",
            "toolCallId": "c3",
            "name": "mcp_mino_suggest_archive",
            "kind": "other",
            "status": "in_progress",
        });
        assert!(
            steps
                .apply(&update, Path::new("/work"), |name| name
                    .starts_with("mcp_mino_"))
                .is_none()
        );
        assert!(steps.known.is_empty());

        let finish = json!({
            "sessionUpdate": "tool_call_update",
            "toolCallId": "c3",
            "status": "completed",
        });
        assert!(
            steps
                .apply(&finish, Path::new("/work"), |name| name
                    .starts_with("mcp_mino_"))
                .is_none()
        );
        assert!(steps.known.is_empty());
    }
}
