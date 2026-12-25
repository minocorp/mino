use std::collections::{HashMap, HashSet};

use serde_json::{Map, Value, json};

use mino_proto::{Question, QuestionOption};

use crate::daemon::agent::Answer;

const OTHER_SUFFIX: &str = "_other";

#[derive(Debug, Default)]
pub struct Elicitations {
    pending: HashMap<String, Pending>,
    next_item: u64,
}

#[derive(Debug)]
struct Pending {
    request_id: Value,
    fields: Vec<Field>,
}

#[derive(Debug)]
struct Field {
    key: String,
    other_key: Option<String>,
    kind: FieldKind,
    choices: Vec<Choice>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum FieldKind {
    String,
    Array,
    Boolean,
    Integer,
    Number,
}

#[derive(Debug)]
struct Choice {
    value: String,
    label: String,
}

impl Elicitations {
    pub fn open(&mut self, request_id: Value, params: &Value) -> Option<(String, Vec<Question>)> {
        if params["mode"].as_str().is_some_and(|mode| mode != "form") {
            return None;
        }
        let schema = &params["requestedSchema"];
        let properties = schema["properties"].as_object()?;
        let (fields, questions) = parse_fields(properties, params["message"].as_str());
        if questions.is_empty() {
            return None;
        }
        let item = params["toolCallId"].as_str().map_or_else(
            || {
                self.next_item += 1;
                format!("elicit-{}", self.next_item)
            },
            str::to_owned,
        );
        self.pending
            .insert(item.clone(), Pending { request_id, fields });
        Some((item, questions))
    }

    pub fn answer(&mut self, answer: &Answer) -> Option<Value> {
        let pending = self.pending.remove(&answer.item)?;
        let mut content = Map::new();
        for (field, reply) in pending.fields.iter().zip(&answer.answers) {
            write_answer(&mut content, field, reply);
        }
        Some(json!({
            "jsonrpc": "2.0",
            "id": pending.request_id,
            "result": {"action": "accept", "content": content},
        }))
    }

    pub fn cancel_all(&mut self) -> Vec<Value> {
        self.pending
            .drain()
            .map(|(_, pending)| cancel_response(&pending.request_id))
            .collect()
    }
}

pub fn decline_response(id: &Value) -> Value {
    json!({"jsonrpc": "2.0", "id": id, "result": {"action": "decline"}})
}

fn cancel_response(id: &Value) -> Value {
    json!({"jsonrpc": "2.0", "id": id, "result": {"action": "cancel"}})
}

fn parse_fields(
    properties: &Map<String, Value>,
    fallback_message: Option<&str>,
) -> (Vec<Field>, Vec<Question>) {
    let mut keys: Vec<&str> = properties.keys().map(String::as_str).collect();
    keys.sort_by(|left, right| compare_field_keys(left, right));
    let companions: HashSet<&str> = keys
        .iter()
        .copied()
        .filter(|key| {
            key.strip_suffix(OTHER_SUFFIX)
                .is_some_and(|base| properties.contains_key(base))
        })
        .collect();
    let mut fields = Vec::new();
    let mut questions = Vec::new();
    let visible_count = keys.len().saturating_sub(companions.len());
    for key in keys {
        if companions.contains(key) {
            continue;
        }
        let prop = &properties[key];
        let other_name = format!("{key}{OTHER_SUFFIX}");
        let other_key = properties.contains_key(&other_name).then_some(other_name);
        let kind = field_kind(prop);
        let choices = parse_choices(prop, kind);
        let text = question_text(prop, key, visible_count == 1, fallback_message);
        let options = choices
            .iter()
            .map(|choice| QuestionOption {
                label: choice.label.clone(),
                description: String::new(),
            })
            .collect();
        questions.push(Question {
            text,
            options,
            is_multiple: kind == FieldKind::Array,
        });
        fields.push(Field {
            key: key.to_owned(),
            other_key,
            kind,
            choices,
        });
    }
    (fields, questions)
}

fn compare_field_keys(left: &str, right: &str) -> std::cmp::Ordering {
    let left_num = question_number(left);
    let right_num = question_number(right);
    match (left_num, right_num) {
        (Some(a), Some(b)) => a.cmp(&b).then_with(|| left.cmp(right)),
        _ => left.cmp(right),
    }
}

fn question_number(key: &str) -> Option<u32> {
    let base = key.strip_suffix(OTHER_SUFFIX).unwrap_or(key);
    base.strip_prefix('q')?.parse().ok()
}

fn field_kind(prop: &Value) -> FieldKind {
    match prop["type"].as_str() {
        Some("array") => FieldKind::Array,
        Some("boolean") => FieldKind::Boolean,
        Some("integer") => FieldKind::Integer,
        Some("number") => FieldKind::Number,
        _ => FieldKind::String,
    }
}

fn parse_choices(prop: &Value, kind: FieldKind) -> Vec<Choice> {
    if kind == FieldKind::Boolean {
        return vec![
            Choice {
                value: "true".into(),
                label: "Yes".into(),
            },
            Choice {
                value: "false".into(),
                label: "No".into(),
            },
        ];
    }
    let source = if kind == FieldKind::Array {
        &prop["items"]
    } else {
        prop
    };
    let variants = source["oneOf"]
        .as_array()
        .or_else(|| source["anyOf"].as_array());
    if let Some(variants) = variants {
        return variants
            .iter()
            .filter_map(|variant| {
                let value = variant["const"].as_str()?.to_owned();
                let label = variant["title"].as_str().unwrap_or(&value).to_owned();
                Some(Choice { value, label })
            })
            .collect();
    }
    source["enum"]
        .as_array()
        .into_iter()
        .flatten()
        .filter_map(Value::as_str)
        .map(|value| Choice {
            value: value.to_owned(),
            label: value.to_owned(),
        })
        .collect()
}

fn question_text(
    prop: &Value,
    key: &str,
    is_single: bool,
    fallback_message: Option<&str>,
) -> String {
    prop["title"]
        .as_str()
        .or_else(|| prop["description"].as_str())
        .or_else(|| is_single.then_some(fallback_message).flatten())
        .unwrap_or(key)
        .to_owned()
}

fn write_answer(content: &mut Map<String, Value>, field: &Field, reply: &str) {
    let trimmed = reply.trim();
    match field.kind {
        FieldKind::Boolean => {
            let is_yes =
                trimmed.eq_ignore_ascii_case("yes") || trimmed.eq_ignore_ascii_case("true");
            content.insert(field.key.clone(), Value::Bool(is_yes));
        }
        FieldKind::Integer => {
            let value = trimmed
                .parse::<i64>()
                .map_or_else(|_| Value::from(trimmed), Value::from);
            content.insert(field.key.clone(), value);
        }
        FieldKind::Number => {
            let value = trimmed
                .parse::<f64>()
                .ok()
                .and_then(serde_json::Number::from_f64)
                .map_or_else(|| Value::from(trimmed), Value::Number);
            content.insert(field.key.clone(), value);
        }
        FieldKind::Array => write_multi_answer(content, field, trimmed),
        FieldKind::String => write_single_answer(content, field, trimmed),
    }
}

fn write_single_answer(content: &mut Map<String, Value>, field: &Field, reply: &str) {
    if field.choices.is_empty() {
        content.insert(field.key.clone(), Value::from(reply));
        return;
    }
    if let Some(matched) = find_choice(&field.choices, reply) {
        content.insert(field.key.clone(), Value::from(matched));
        return;
    }
    if let Some(other_key) = &field.other_key {
        content.insert(other_key.clone(), Value::from(reply));
    } else {
        content.insert(field.key.clone(), Value::from(reply));
    }
}

fn write_multi_answer(content: &mut Map<String, Value>, field: &Field, reply: &str) {
    let mut selected = Vec::new();
    let mut extras = Vec::new();
    for part in reply
        .split(',')
        .map(str::trim)
        .filter(|part| !part.is_empty())
    {
        if let Some(matched) = find_choice(&field.choices, part) {
            selected.push(Value::from(matched));
        } else {
            extras.push(part);
        }
    }
    if !extras.is_empty() {
        let combined = extras.join(", ");
        if let Some(other_key) = &field.other_key {
            content.insert(other_key.clone(), Value::from(combined));
        } else {
            selected.push(Value::from(combined));
        }
    }
    if !selected.is_empty() {
        content.insert(field.key.clone(), Value::Array(selected));
    }
}

fn find_choice<'a>(choices: &'a [Choice], reply: &str) -> Option<&'a str> {
    choices
        .iter()
        .find(|choice| {
            choice.label.eq_ignore_ascii_case(reply) || choice.value.eq_ignore_ascii_case(reply)
        })
        .map(|choice| choice.value.as_str())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn antigravity_question() -> Value {
        json!({
            "sessionId": "s1",
            "toolCallId": "call_1",
            "mode": "form",
            "message": "The agent has a question.",
            "requestedSchema": {
                "type": "object",
                "properties": {
                    "q1": {
                        "type": "string",
                        "title": "Pick one",
                        "oneOf": [
                            {"const": "1", "title": "Alpha"},
                            {"const": "2", "title": "Beta"},
                        ],
                    },
                    "q1_other": {
                        "type": "string",
                        "title": "Other",
                    },
                },
            },
        })
    }

    #[test]
    fn paired_other_field_folds_into_the_parent_question() {
        let mut elicitations = Elicitations::default();
        let (item, questions) = elicitations
            .open(json!("1"), &antigravity_question())
            .unwrap();
        assert_eq!(item, "call_1");
        assert_eq!(questions.len(), 1);
        assert_eq!(questions[0].text, "Pick one");
        assert_eq!(questions[0].options.len(), 2);
        assert_eq!(questions[0].options[0].label, "Alpha");
    }

    #[test]
    fn choosing_an_option_sends_its_const_value() {
        let mut elicitations = Elicitations::default();
        let (item, questions) = elicitations
            .open(json!("1"), &antigravity_question())
            .unwrap();
        let reply = elicitations
            .answer(&Answer {
                id: 1,
                item,
                questions,
                answers: vec!["Beta".into()],
            })
            .unwrap();
        assert_eq!(reply["id"], "1");
        assert_eq!(reply["result"]["action"], "accept");
        assert_eq!(reply["result"]["content"], json!({"q1": "2"}));
    }

    #[test]
    fn custom_answer_routes_to_the_companion_other_field() {
        let mut elicitations = Elicitations::default();
        let (item, questions) = elicitations
            .open(json!("1"), &antigravity_question())
            .unwrap();
        let reply = elicitations
            .answer(&Answer {
                id: 1,
                item,
                questions,
                answers: vec!["Gamma".into()],
            })
            .unwrap();
        assert_eq!(reply["result"]["content"], json!({"q1_other": "Gamma"}));
    }

    #[test]
    fn url_mode_elicitations_are_not_opened_as_forms() {
        let mut elicitations = Elicitations::default();
        assert!(
            elicitations
                .open(
                    json!("2"),
                    &json!({"mode": "url", "url": "https://example.com"})
                )
                .is_none()
        );
    }

    #[test]
    fn multi_answer_without_other_field_keeps_selected_and_extra_values() {
        let mut elicitations = Elicitations::default();
        let params = json!({
            "toolCallId": "call_multi",
            "mode": "form",
            "requestedSchema": {
                "type": "object",
                "properties": {
                    "q1": {
                        "type": "array",
                        "title": "Pick many",
                        "items": {
                            "oneOf": [
                                {"const": "a", "title": "Alpha"},
                                {"const": "b", "title": "Beta"},
                            ],
                        },
                    },
                },
            },
        });
        let (item, questions) = elicitations.open(json!("3"), &params).unwrap();
        let reply = elicitations
            .answer(&Answer {
                id: 1,
                item,
                questions,
                answers: vec!["Alpha, Custom".into()],
            })
            .unwrap();
        assert_eq!(reply["result"]["content"], json!({"q1": ["a", "Custom"]}));
    }
}
