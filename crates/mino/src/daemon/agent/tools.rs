use std::path::PathBuf;

use serde::Deserialize;
use serde_json::{Value, json};

pub const NAMESPACE: &str = "mino";
pub const UNAVAILABLE: &str = "This tool is not available here or got the wrong input.";
pub const SHOWN_IMAGES_MAX: usize = 4;
pub const TOOLS: [Tool; 2] = [
    Tool {
        name: "show_images",
        description: include_str!("tools/show_images.md"),
        input_schema: images_input,
    },
    Tool {
        name: "suggest_archive",
        description: include_str!("tools/suggest_archive.md"),
        input_schema: no_input,
    },
];

#[derive(Debug)]
pub struct Tool {
    pub name: &'static str,
    pub description: &'static str,
    pub input_schema: fn() -> Value,
}

#[derive(Debug, Clone, PartialEq, Eq, Deserialize)]
#[serde(tag = "name", content = "input", rename_all = "snake_case")]
pub enum ToolCall {
    ShowImages { images: Vec<ImageFile> },
    SuggestArchive {},
}

#[derive(Debug, Clone, PartialEq, Eq, Deserialize)]
pub struct ImageFile {
    pub path: PathBuf,
    pub caption: String,
}

impl ToolCall {
    pub fn parse(name: &str, input: &Value) -> Option<Self> {
        serde_json::from_value(json!({"name": name, "input": input})).ok()
    }
}

fn images_input() -> Value {
    json!({
        "type": "object",
        "properties": {
            "images": {
                "type": "array",
                "minItems": 1,
                "maxItems": SHOWN_IMAGES_MAX,
                "items": {
                    "type": "object",
                    "properties": {
                        "path": {"type": "string", "description": "Path of the image file"},
                        "caption": {"type": "string", "description": "What the image shows, in a few words"},
                    },
                    "required": ["path", "caption"],
                    "additionalProperties": false,
                },
            },
        },
        "required": ["images"],
        "additionalProperties": false,
    })
}

fn no_input() -> Value {
    json!({"type": "object", "properties": {}, "additionalProperties": false})
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn every_listed_tool_can_be_called() {
        let image = json!({"path": "/tmp/home.png", "caption": "Home"});
        for tool in &TOOLS {
            let input = match tool.name {
                "show_images" => json!({"images": [image]}),
                _ => json!({}),
            };
            assert!(ToolCall::parse(tool.name, &input).is_some());
        }
    }

    #[test]
    fn unknown_tools_and_wrong_input_are_refused() {
        assert_eq!(ToolCall::parse("delete_everything", &json!({})), None);
        assert_eq!(ToolCall::parse("show_images", &json!({})), None);
    }
}
