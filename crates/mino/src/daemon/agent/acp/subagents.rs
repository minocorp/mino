use std::collections::HashMap;
use std::path::Path;

use serde_json::Value;

use mino_proto::Outcome;

use crate::daemon::agent::acp::steps::Steps;
use crate::daemon::agent::acp::{ActiveText, append_chunk, flush_text};
use crate::daemon::agent::{Delegation, Output};

#[derive(Debug, Default)]
pub struct Subagents {
    children: HashMap<String, Child>,
}

#[derive(Debug, Default)]
struct Child {
    steps: Steps,
    is_active: bool,
    active_text: Option<ActiveText>,
    fallback_text: u64,
}

impl Subagents {
    pub fn update(&mut self, update: &Value) -> Vec<Output> {
        let Some(id) = update["sessionId"].as_str() else {
            return Vec::new();
        };
        let mut outputs = Vec::new();
        let is_new = !self.children.contains_key(id);
        let child = self.children.entry(id.to_owned()).or_default();
        if is_new {
            child.is_active = true;
            let name = update["title"]
                .as_str()
                .filter(|title| !title.is_empty())
                .unwrap_or("Subagent")
                .to_owned();
            let role = update["description"]
                .as_str()
                .filter(|desc| !desc.is_empty())
                .map(str::to_owned);
            outputs.push(Output::Delegated {
                item: format!("subagent-{id}"),
                delegation: Delegation {
                    subagent: id.to_owned(),
                    name,
                    role,
                    prompt: String::new(),
                },
            });
        }
        if let Some(outcome) = terminal_outcome(&update["state"])
            && child.is_active
        {
            child.is_active = false;
            if let Some(said) = flush_text(&mut child.active_text, &mut child.fallback_text) {
                outputs.push(Output::Inside {
                    subagent: id.to_owned(),
                    output: Box::new(said),
                });
            }
            outputs.push(Output::Returned {
                subagent: id.to_owned(),
                outcome,
            });
        }
        outputs
    }

    pub fn inside(
        &mut self,
        session_id: &str,
        update: &Value,
        folder: &Path,
        is_suppressed: impl Fn(&str) -> bool,
    ) -> Vec<Output> {
        let Some(child) = self.children.get_mut(session_id) else {
            return Vec::new();
        };
        let mut inner = Vec::new();
        match update["sessionUpdate"].as_str() {
            Some("agent_message_chunk") => {
                append_chunk(
                    &mut child.active_text,
                    &mut child.fallback_text,
                    "sub-msg",
                    update,
                    &mut inner,
                );
            }
            Some("tool_call") => {
                if let Some(said) = flush_text(&mut child.active_text, &mut child.fallback_text) {
                    inner.push(said);
                }
                if let Some(stepped) = child.steps.apply(update, folder, is_suppressed) {
                    inner.push(stepped);
                }
            }
            Some("tool_call_update") => {
                if let Some(stepped) = child.steps.apply(update, folder, is_suppressed) {
                    inner.push(stepped);
                }
            }
            _ => {}
        }
        inner
            .into_iter()
            .map(|output| Output::Inside {
                subagent: session_id.to_owned(),
                output: Box::new(output),
            })
            .collect()
    }

    pub fn is_busy(&self) -> bool {
        self.children.values().any(|child| child.is_active)
    }

    pub fn active_ids(&self) -> Vec<String> {
        self.children
            .iter()
            .filter(|(_, child)| child.is_active)
            .map(|(id, _)| id.clone())
            .collect()
    }

    pub fn contains(&self, session_id: &str) -> bool {
        self.children.contains_key(session_id)
    }
}

fn terminal_outcome(state: &Value) -> Option<Outcome> {
    let status = state["status"]
        .as_str()
        .or_else(|| state["state"].as_str())
        .or_else(|| state.as_str())?;
    match status {
        "completed" | "idle" | "done" => Some(Outcome::Done),
        "cancelled" | "stopped" => Some(Outcome::Stopped),
        "failed" | "error" => Some(Outcome::Failed {
            message: state["error"]
                .as_str()
                .unwrap_or("subagent failed")
                .to_owned(),
        }),
        _ => None,
    }
}

#[cfg(test)]
mod tests {
    use serde_json::json;

    use super::*;

    #[test]
    fn child_session_announces_routes_updates_and_returns() {
        let mut subagents = Subagents::default();
        let announced = subagents.update(&json!({
            "sessionUpdate": "subagent_update",
            "sessionId": "child-1",
            "title": "Codebase Researcher",
            "description": "Explore crate",
        }));
        assert!(
            matches!(&announced[0], Output::Delegated { delegation, .. } if delegation.subagent == "child-1")
        );
        assert!(subagents.is_busy());

        let chunk = subagents.inside(
            "child-1",
            &json!({
                "sessionUpdate": "agent_message_chunk",
                "messageId": "m1",
                "content": {"type": "text", "text": "Found it"},
            }),
            Path::new("/work"),
            |_| false,
        );
        assert_eq!(
            chunk,
            [Output::Inside {
                subagent: "child-1".into(),
                output: Box::new(Output::Wrote {
                    item: "m1".into(),
                    text: "Found it".into(),
                }),
            }]
        );

        let finished = subagents.update(&json!({
            "sessionUpdate": "subagent_update",
            "sessionId": "child-1",
            "state": {"status": "completed"},
        }));
        assert_eq!(
            finished,
            [
                Output::Inside {
                    subagent: "child-1".into(),
                    output: Box::new(Output::Said {
                        item: "m1".into(),
                        text: "Found it".into(),
                    }),
                },
                Output::Returned {
                    subagent: "child-1".into(),
                    outcome: Outcome::Done,
                },
            ]
        );
        assert!(!subagents.is_busy());
    }

    #[test]
    fn child_chunks_without_message_id_stay_in_one_block_until_boundary() {
        let mut subagents = Subagents::default();
        subagents.update(&json!({
            "sessionUpdate": "subagent_update",
            "sessionId": "child-1",
            "title": "Worker",
        }));

        let first = subagents.inside(
            "child-1",
            &json!({
                "sessionUpdate": "agent_message_chunk",
                "content": {"type": "text", "text": "Part 1 "},
            }),
            Path::new("/work"),
            |_| false,
        );
        let second = subagents.inside(
            "child-1",
            &json!({
                "sessionUpdate": "agent_message_chunk",
                "content": {"type": "text", "text": "Part 2"},
            }),
            Path::new("/work"),
            |_| false,
        );
        assert_eq!(
            first,
            [Output::Inside {
                subagent: "child-1".into(),
                output: Box::new(Output::Wrote {
                    item: "sub-msg-0".into(),
                    text: "Part 1 ".into(),
                }),
            }]
        );
        assert_eq!(
            second,
            [Output::Inside {
                subagent: "child-1".into(),
                output: Box::new(Output::Wrote {
                    item: "sub-msg-0".into(),
                    text: "Part 2".into(),
                }),
            }]
        );

        let tool = subagents.inside(
            "child-1",
            &json!({
                "sessionUpdate": "tool_call",
                "toolCallId": "t1",
                "name": "read_file",
                "kind": "read",
                "status": "in_progress",
                "locations": [{"path": "/work/a.rs"}],
            }),
            Path::new("/work"),
            |_| false,
        );
        assert_eq!(
            tool[0],
            Output::Inside {
                subagent: "child-1".into(),
                output: Box::new(Output::Said {
                    item: "sub-msg-0".into(),
                    text: "Part 1 Part 2".into(),
                }),
            }
        );
        assert!(matches!(
            &tool[1],
            Output::Inside { output, .. } if matches!(output.as_ref(), Output::Stepped { .. })
        ));

        let next = subagents.inside(
            "child-1",
            &json!({
                "sessionUpdate": "agent_message_chunk",
                "content": {"type": "text", "text": "After"},
            }),
            Path::new("/work"),
            |_| false,
        );
        assert_eq!(
            next,
            [Output::Inside {
                subagent: "child-1".into(),
                output: Box::new(Output::Wrote {
                    item: "sub-msg-1".into(),
                    text: "After".into(),
                }),
            }]
        );
    }
}
