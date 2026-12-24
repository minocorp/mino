use serde::Deserialize;
use serde_json::{Value, json};

pub const NAMESPACE: &str = "mino";
pub const TOOLS: [Tool; 1] = [Tool {
    name: "suggest_archive",
    description: include_str!("tools/suggest_archive.md"),
    input_schema: no_input,
}];

#[derive(Debug)]
pub struct Tool {
    pub name: &'static str,
    pub description: &'static str,
    pub input_schema: fn() -> Value,
}

#[derive(Debug, Clone, PartialEq, Eq, Deserialize)]
#[serde(tag = "name", content = "input", rename_all = "snake_case")]
pub enum ToolCall {
    SuggestArchive {},
}

impl ToolCall {
    pub fn parse(name: &str, input: &Value) -> Option<Self> {
        serde_json::from_value(json!({"name": name, "input": input})).ok()
    }
}

pub fn reply_to(call: Option<&ToolCall>) -> &'static str {
    match call {
        Some(ToolCall::SuggestArchive {}) => "Suggested. Now write your final reply.",
        None => "This tool is not available here or got the wrong input.",
    }
}

fn no_input() -> Value {
    json!({"type": "object", "properties": {}, "additionalProperties": false})
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn every_listed_tool_can_be_called() {
        for tool in &TOOLS {
            assert!(ToolCall::parse(tool.name, &json!({})).is_some());
        }
    }

    #[test]
    fn unknown_tools_are_refused() {
        assert_eq!(ToolCall::parse("delete_everything", &json!({})), None);
    }
}
