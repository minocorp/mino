use std::io;
use std::path::{Path, PathBuf};

use anyhow::{Context, Result};
use serde::{Deserialize, Serialize};
use tokio::io::AsyncWriteExt;

use mino_proto::{Attachment, Session, SessionStatus};

use crate::daemon::agent::Resume;
use crate::daemon::sessions::conversation::Record;
use crate::daemon::stored;

const SUMMARY_FILE: &str = "session.json";

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Summary {
    #[serde(flatten)]
    pub session: Session,
    pub folder: PathBuf,
    #[serde(default)]
    pub is_renamed: bool,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub resume: Option<Resume>,
}

#[derive(Debug, Clone)]
pub struct Store {
    dir: PathBuf,
}

impl Store {
    pub fn new(root: &Path, id: &str) -> Self {
        Self { dir: root.join(id) }
    }

    pub fn objects(&self) -> PathBuf {
        self.dir.join("objects")
    }

    pub async fn create(&self) -> Result<()> {
        tokio::fs::create_dir_all(&self.dir)
            .await
            .context("failed to create the session folder")
    }

    pub async fn delete(&self) -> Result<()> {
        tokio::fs::remove_dir_all(&self.dir)
            .await
            .context("failed to delete the session folder")
    }

    pub async fn attachments(&self) -> Result<Vec<Attachment>> {
        let records = self.records().await?;
        Ok(records
            .iter()
            .flat_map(Record::attachments)
            .cloned()
            .collect())
    }

    pub async fn save(&self, summary: &Summary) -> Result<()> {
        stored::save(&self.dir.join(SUMMARY_FILE), summary).await
    }

    pub async fn records(&self) -> Result<Vec<Record>> {
        let text = match tokio::fs::read_to_string(self.transcript()).await {
            Ok(text) => text,
            Err(err) if err.kind() == io::ErrorKind::NotFound => return Ok(Vec::new()),
            Err(err) => return Err(err).context("failed to read the conversation"),
        };
        Ok(text
            .lines()
            .filter_map(|line| serde_json::from_str(line).ok())
            .collect())
    }

    pub async fn append(&self, records: &[Record]) -> Result<()> {
        if records.is_empty() {
            return Ok(());
        }
        let mut file = tokio::fs::OpenOptions::new()
            .create(true)
            .append(true)
            .open(self.transcript())
            .await
            .context("failed to open the conversation")?;
        file.write_all(to_lines(records).as_bytes())
            .await
            .context("failed to save the conversation")?;
        file.flush()
            .await
            .context("failed to save the conversation")
    }

    pub async fn rewrite(&self, records: &[Record]) -> Result<()> {
        let staged = self.dir.join("transcript.tmp");
        tokio::fs::write(&staged, to_lines(records))
            .await
            .context("failed to save the conversation")?;
        tokio::fs::rename(&staged, self.transcript())
            .await
            .context("failed to replace the conversation")
    }

    fn transcript(&self) -> PathBuf {
        self.dir.join("transcript.jsonl")
    }
}

pub async fn load_all(root: &Path) -> Result<Vec<Summary>> {
    let mut entries = match tokio::fs::read_dir(root).await {
        Ok(entries) => entries,
        Err(err) if err.kind() == io::ErrorKind::NotFound => return Ok(Vec::new()),
        Err(err) => return Err(err).context("failed to list sessions"),
    };
    let mut summaries = Vec::new();
    while let Some(entry) = entries.next_entry().await? {
        let file = entry.path().join(SUMMARY_FILE);
        let Ok(bytes) = tokio::fs::read(&file).await else {
            continue;
        };
        if let Ok(summary) = serde_json::from_slice(&bytes) {
            summaries.push(at_rest(summary));
        }
    }
    Ok(summaries)
}

fn at_rest(mut summary: Summary) -> Summary {
    if summary.session.status == SessionStatus::Working {
        summary.session.status = SessionStatus::Idle;
        summary.session.working_since_ms = None;
    }
    summary
}

fn to_lines(records: &[Record]) -> String {
    let mut lines = String::new();
    for record in records {
        lines.push_str(&serde_json::to_string(record).expect("records always serialize"));
        lines.push('\n');
    }
    lines
}
