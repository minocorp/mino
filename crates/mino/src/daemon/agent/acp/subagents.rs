use std::collections::HashMap;
use std::path::Path;

use serde_json::Value;

use mino_proto::Outcome;

use crate::daemon::agent::acp::steps::Steps;
use crate::daemon::agent::{Delegation, Output};

#[derive(Debug, Default)]
pub struct Subagents {
    children: HashMap<String, Child>,
}

#[derive(Debug, Default)]
struct Child {
    steps: Steps,
    is_active: bool,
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
        let inner = match update["sessionUpdate"].as_str() {
            Some("agent_message_chunk") => {
                let text = update["content"]["text"].as_str().unwrap_or_default();
                if text.is_empty() {
                    None
                } else {
                    let item = update["messageId"].as_str().map_or_else(
                        || {
                            child.fallback_text += 1;
                            format!("sub-msg-{}", child.fallback_text)
                        },
                        str::to_owned,
                    );
                    Some(Output::Wrote {
                        item,
                        text: text.to_owned(),
                    })
                }
            }
            Some("tool_call" | "tool_call_update") => {
                child.steps.apply(update, folder, is_suppressed)
            }
            _ => None,
        };
        inner
            .map(|output| Output::Inside {
                subagent: session_id.to_owned(),
                output: Box::new(output),
            })
            .into_iter()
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
            [Output::Returned {
                subagent: "child-1".into(),
                outcome: Outcome::Done,
            }]
        );
        assert!(!subagents.is_busy());
    }
}
