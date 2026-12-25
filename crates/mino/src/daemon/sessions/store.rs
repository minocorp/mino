use std::io;
use std::path::{Path, PathBuf};

use anyhow::{Context, Result, bail};
use serde::{Deserialize, Serialize};
use tokio::io::AsyncWriteExt;

use mino_proto::{Latest, PullRequestState, Session, SessionStatus};

use crate::daemon::agent::Resume;
use crate::daemon::git::Head;
use crate::daemon::sessions::conversation::{Conversation, Record};
use crate::daemon::stored;

const SUMMARY_FILE: &str = "session.json";
const SUBAGENTS_DIR: &str = "subagents";

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Summary {
    #[serde(flatten)]
    pub session: Session,
    pub folder: PathBuf,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub cleared: Option<Head>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub last_branch: Option<String>,
    #[serde(default)]
    pub is_renamed: bool,
    #[serde(default)]
    pub has_archive_suggestion: bool,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub resume: Option<Resume>,
}

impl Summary {
    pub fn is_clearable(&self) -> bool {
        self.session.is_archived
            && self.session.worktree_branch.is_some()
            && self.cleared.is_none()
            && self.folder.exists()
    }

    pub fn settle_archive_suggestion(&mut self) {
        let is_unmerged = self.session.pull_request.as_ref().is_some_and(|known| {
            matches!(
                known.state,
                PullRequestState::Draft | PullRequestState::Open
            )
        });
        self.session.is_archive_suggested = self.has_archive_suggestion
            && self.session.status == SessionStatus::Idle
            && !self.session.is_archived
            && !is_unmerged;
    }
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

    pub async fn uploads(&self) -> Result<Vec<String>> {
        let records = self.records().await?;
        let mut ids: Vec<String> = records.iter().flat_map(Record::uploads).collect();
        if let Ok(bytes) = tokio::fs::read(self.dir.join(SUMMARY_FILE)).await
            && let Ok(summary) = serde_json::from_slice::<Summary>(&bytes)
        {
            ids.extend(
                summary
                    .session
                    .queued
                    .into_iter()
                    .flat_map(|item| item.draft.attachments)
                    .map(|file| file.id),
            );
        }
        Ok(ids)
    }

    pub async fn save(&self, summary: &Summary) -> Result<()> {
        stored::save(&self.dir.join(SUMMARY_FILE), summary).await
    }

    pub async fn records(&self) -> Result<Vec<Record>> {
        read_records(&self.transcript()).await
    }

    pub async fn subagent_records(&self, id: &str) -> Result<Vec<Record>> {
        read_records(&self.subagent(id)?).await
    }

    pub async fn append(&self, records: &[Record]) -> Result<()> {
        append_records(&self.transcript(), records).await
    }

    pub async fn append_subagent(&self, id: &str, records: &[Record]) -> Result<()> {
        let path = self.subagent(id)?;
        tokio::fs::create_dir_all(self.dir.join(SUBAGENTS_DIR))
            .await
            .context("failed to create the subagents folder")?;
        append_records(&path, records).await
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

    fn subagent(&self, id: &str) -> Result<PathBuf> {
        let is_file_name = !id.is_empty()
            && id
                .chars()
                .all(|letter| letter.is_ascii_alphanumeric() || "-_".contains(letter));
        if !is_file_name {
            bail!("unknown subagent");
        }
        Ok(self.dir.join(SUBAGENTS_DIR).join(format!("{id}.jsonl")))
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
            let mut summary = at_rest(summary);
            if is_missing_latest(&summary.session) {
                summary.session.latest = latest_of(root, &summary).await;
            }
            summaries.push(summary);
        }
    }
    Ok(summaries)
}

fn at_rest(mut summary: Summary) -> Summary {
    if summary.session.status == SessionStatus::Working {
        summary.session.status = SessionStatus::Idle;
        summary.session.working_since_ms = None;
        summary.has_archive_suggestion = false;
    }
    if matches!(summary.session.latest, Some(Latest::Step { .. })) {
        summary.session.latest = None;
    }
    summary.session.background.clear();
    summary.session.delay = None;
    summary
}

fn is_missing_latest(session: &Session) -> bool {
    let is_waiting = session.is_unread || session.status != SessionStatus::Idle;
    is_waiting && !session.is_archived && session.latest.is_none()
}

async fn latest_of(root: &Path, summary: &Summary) -> Option<Latest> {
    let store = Store::new(root, &summary.session.id);
    let records = store.records().await.ok()?;
    let latest = Conversation::load(records).latest()?;
    let mut filled = summary.clone();
    filled.session.latest = Some(latest.clone());
    let _ = store.save(&filled).await;
    Some(latest)
}

async fn read_records(path: &Path) -> Result<Vec<Record>> {
    let text = match tokio::fs::read_to_string(path).await {
        Ok(text) => text,
        Err(err) if err.kind() == io::ErrorKind::NotFound => return Ok(Vec::new()),
        Err(err) => return Err(err).context("failed to read the conversation"),
    };
    Ok(text
        .lines()
        .filter_map(|line| serde_json::from_str(line).ok())
        .collect())
}

async fn append_records(path: &Path, records: &[Record]) -> Result<()> {
    if records.is_empty() {
        return Ok(());
    }
    let mut file = tokio::fs::OpenOptions::new()
        .create(true)
        .append(true)
        .open(path)
        .await
        .context("failed to open the conversation")?;
    file.write_all(to_lines(records).as_bytes())
        .await
        .context("failed to save the conversation")?;
    file.flush()
        .await
        .context("failed to save the conversation")
}

fn to_lines(records: &[Record]) -> String {
    let mut lines = String::new();
    for record in records {
        lines.push_str(&serde_json::to_string(record).expect("records always serialize"));
        lines.push('\n');
    }
    lines
}
