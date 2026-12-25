mod acp;
mod antigravity;
mod claude;
mod codex;
mod installed;
mod mcp;
mod process;
mod tools;

use std::fmt;
use std::path::{Path, PathBuf};

use anyhow::Result;
use serde::{Deserialize, Serialize};
use serde_json::Value;
use tokio::sync::mpsc;

use mino_proto::{
    Agent, ContextUsage, Delay, EndedTask, Model, ModelChoice, Outcome, Question, SlashCommand,
    Step, StepStatus, UsageLimit,
};

use crate::daemon::tailscale::BoxFuture;

pub use installed::InstalledAgents;
pub use process::AgentProcess;
pub use tools::{ImageFile, SHOWN_IMAGES_MAX, ToolCall};

const OUTPUT_MAX_BYTES: usize = 20_000;

pub trait Agents: fmt::Debug + Send + Sync {
    fn launch(&self, launch: Launch) -> BoxFuture<'_, Result<AgentProcess>>;
    fn catalog(&self, agent: Agent, folder: PathBuf) -> BoxFuture<'_, Result<Catalog>>;
}

#[derive(Debug, Clone)]
pub struct Launch {
    pub choice: ModelChoice,
    pub folder: PathBuf,
    pub resume: Option<Resume>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Resume {
    pub id: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub rewind: Option<String>,
}

#[derive(Debug, Clone, Default)]
pub struct Catalog {
    pub models: Vec<Model>,
    pub commands: Vec<SlashCommand>,
}

#[derive(Debug, Clone)]
pub enum Input {
    Message(Message),
    Answer(Answer),
    Stop,
    Peek(Peek),
    StopTask {
        task: String,
    },
    Return {
        id: Value,
        result: Result<String, String>,
    },
}

#[derive(Debug, Clone)]
pub struct Peek {
    pub task: String,
    pub reply: mpsc::Sender<String>,
}

#[derive(Debug, Clone)]
pub struct Message {
    pub id: u64,
    pub text: String,
    pub files: Vec<AttachedFile>,
    pub model: String,
    pub effort: Option<String>,
}

#[derive(Debug, Clone)]
pub struct AttachedFile {
    pub path: PathBuf,
    pub image: Option<Image>,
}

#[derive(Debug, Clone)]
pub struct Image {
    pub media_type: String,
    pub base64: String,
}

#[derive(Debug, Clone)]
pub struct Answer {
    pub id: u64,
    pub item: String,
    pub questions: Vec<Question>,
    pub answers: Vec<String>,
}

#[derive(Debug, Clone, PartialEq)]
pub enum Output {
    Started {
        id: String,
    },
    Titled {
        title: String,
    },
    Anchored {
        at: String,
    },
    Read {
        message: u64,
    },
    Wrote {
        item: String,
        text: String,
    },
    Said {
        item: String,
        text: String,
    },
    Stepped {
        item: String,
        step: Step,
        detail: String,
    },
    Asked {
        item: String,
        questions: Vec<Question>,
    },
    Called {
        id: Value,
        call: ToolCall,
    },
    Delegated {
        item: String,
        delegation: Delegation,
    },
    Inside {
        subagent: String,
        output: Box<Self>,
    },
    Returned {
        subagent: String,
        outcome: Outcome,
    },
    Background {
        tasks: Vec<RunningTask>,
    },
    Woke {
        by: EndedTask,
    },
    Delayed {
        delay: Option<Delay>,
    },
    Used {
        context: ContextUsage,
    },
    Limited {
        limits: Vec<UsageLimit>,
    },
    Finished {
        outcome: Outcome,
    },
    Exited {
        error: String,
    },
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct RunningTask {
    pub id: String,
    pub item: Option<String>,
    pub title: String,
    pub started_at_ms: u64,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Delegation {
    pub subagent: String,
    pub name: String,
    pub role: Option<String>,
    pub prompt: String,
}

impl Output {
    pub fn opens_turn(&self) -> bool {
        match self {
            Self::Stepped { step, .. } => step.status == StepStatus::Running && !step.is_background,
            Self::Woke { .. }
            | Self::Anchored { .. }
            | Self::Wrote { .. }
            | Self::Said { .. }
            | Self::Asked { .. }
            | Self::Called { .. }
            | Self::Delegated { .. } => true,
            Self::Started { .. }
            | Self::Titled { .. }
            | Self::Read { .. }
            | Self::Inside { .. }
            | Self::Returned { .. }
            | Self::Background { .. }
            | Self::Delayed { .. }
            | Self::Used { .. }
            | Self::Limited { .. }
            | Self::Finished { .. }
            | Self::Exited { .. } => false,
        }
    }

    pub fn is_last(&self) -> bool {
        matches!(
            self,
            Self::Exited { .. }
                | Self::Finished {
                    outcome: Outcome::Failed { .. }
                }
        )
    }
}

pub fn rewind(
    agent: Agent,
    id: String,
    last_kept: Option<String>,
    first_removed: Option<String>,
) -> Option<Resume> {
    let last_kept = last_kept?;
    let rewind = match agent {
        Agent::Claude | Agent::Antigravity => Some(last_kept),
        Agent::Codex => first_removed,
    };
    Some(Resume { id, rewind })
}

fn answer_text(answer: &Answer) -> String {
    let lines: Vec<String> = answer
        .questions
        .iter()
        .zip(&answer.answers)
        .map(|(question, answer)| format!("{} {answer}", question.text))
        .collect();
    lines.join("\n")
}

fn text_with_files<'a>(text: &str, files: impl Iterator<Item = &'a AttachedFile>) -> String {
    let paths: Vec<String> = files
        .map(|file| format!("- {}", file.path.display()))
        .collect();
    if paths.is_empty() {
        return text.to_owned();
    }
    format!("{text}\n\nAttached files:\n{}", paths.join("\n"))
        .trim_start()
        .to_owned()
}

fn items(value: &Value) -> impl Iterator<Item = &Value> {
    value.as_array().into_iter().flatten()
}

fn text(value: &Value) -> String {
    value.as_str().unwrap_or_default().to_owned()
}

fn relative(path: &str, folder: &Path) -> String {
    Path::new(path)
        .strip_prefix(folder)
        .map_or_else(|_| path.to_owned(), |inner| inner.display().to_string())
}

fn first_line(text: &str) -> String {
    text.trim().lines().next().unwrap_or_default().to_owned()
}

fn count_lines(diff: &str, sign: char) -> u32 {
    let count = diff.lines().filter(|line| line.starts_with(sign)).count();
    u32::try_from(count).unwrap_or(u32::MAX)
}

fn signed_lines(content: &str, sign: char) -> String {
    let lines: Vec<String> = content
        .lines()
        .map(|line| format!("{sign}{line}"))
        .collect();
    lines.join("\n")
}

fn command_detail(command: &str, output: &str) -> String {
    let output = output.trim_end().replace("\r\n", "\n");
    let mut start = output.len().saturating_sub(OUTPUT_MAX_BYTES);
    while !output.is_char_boundary(start) {
        start += 1;
    }
    let ellipsis = if start == 0 { "" } else { "…" };
    format!("$ {command}\n{ellipsis}{}", &output[start..])
        .trim_end()
        .to_owned()
}

#[cfg(test)]
mod tests {
    use super::*;

    fn rewound(
        agent: Agent,
        last_kept: Option<&str>,
        first_removed: Option<&str>,
    ) -> Option<Resume> {
        rewind(
            agent,
            "s".into(),
            last_kept.map(str::to_owned),
            first_removed.map(str::to_owned),
        )
    }

    #[test]
    fn claude_rewinds_to_the_last_kept_point() {
        let resume = rewound(Agent::Claude, Some("kept"), Some("removed")).unwrap();
        assert_eq!(resume.rewind.as_deref(), Some("kept"));
    }

    #[test]
    fn codex_rewinds_before_the_first_removed_point() {
        let resume = rewound(Agent::Codex, Some("kept"), Some("removed")).unwrap();
        assert_eq!(resume.rewind.as_deref(), Some("removed"));
    }

    #[test]
    fn antigravity_rewinds_to_the_last_kept_point() {
        let resume = rewound(Agent::Antigravity, Some("kept"), Some("removed")).unwrap();
        assert_eq!(resume.rewind.as_deref(), Some("kept"));
    }

    #[test]
    fn undoing_every_turn_starts_over() {
        assert_eq!(rewound(Agent::Claude, None, Some("removed")), None);
        assert_eq!(rewound(Agent::Codex, None, Some("removed")), None);
        assert_eq!(rewound(Agent::Antigravity, None, Some("removed")), None);
    }

    #[test]
    fn terminal_line_endings_become_plain_ones() {
        assert_eq!(command_detail("make", "one\r\ntwo\r\n"), "$ make\none\ntwo");
    }

    #[test]
    fn long_command_output_keeps_its_end() {
        let detail = command_detail("make", &format!("{}끝\n", "가".repeat(10_000)));
        assert!(detail.starts_with("$ make\n…"));
        assert!(detail.ends_with('끝'));
        assert!(detail.len() < 21_000);
    }

    #[test]
    fn attached_files_are_listed_below_the_text() {
        let file = AttachedFile {
            path: "/tmp/report.pdf".into(),
            image: None,
        };
        assert_eq!(
            text_with_files("Summarize", [&file].into_iter()),
            "Summarize\n\nAttached files:\n- /tmp/report.pdf"
        );
        assert_eq!(
            text_with_files("", [&file].into_iter()),
            "Attached files:\n- /tmp/report.pdf"
        );
    }
}
