use serde::{Deserialize, Serialize};
use ts_rs::TS;

use crate::agent::Agent;
use crate::pull_request::PullRequest;
use crate::rpc::Method;

#[derive(Debug)]
pub struct SessionsStart;

impl Method for SessionsStart {
    const NAME: &'static str = "sessions/start";
    type Params = SessionsStartParams;
    type Output = Session;
}

#[derive(Debug)]
pub struct SessionsSend;

impl Method for SessionsSend {
    const NAME: &'static str = "sessions/send";
    type Params = SessionsSendParams;
    type Output = ();
}

#[derive(Debug)]
pub struct SessionsAnswer;

impl Method for SessionsAnswer {
    const NAME: &'static str = "sessions/answer";
    type Params = SessionsAnswerParams;
    type Output = ();
}

#[derive(Debug)]
pub struct SessionsStop;

impl Method for SessionsStop {
    const NAME: &'static str = "sessions/stop";
    type Params = SessionParams;
    type Output = Draft;
}

#[derive(Debug)]
pub struct SessionsUndo;

impl Method for SessionsUndo {
    const NAME: &'static str = "sessions/undo";
    type Params = SessionsUndoParams;
    type Output = Draft;
}

#[derive(Debug)]
pub struct SessionsRead;

impl Method for SessionsRead {
    const NAME: &'static str = "sessions/read";
    type Params = SessionParams;
    type Output = ();
}

#[derive(Debug)]
pub struct SessionsUnread;

impl Method for SessionsUnread {
    const NAME: &'static str = "sessions/unread";
    type Params = SessionsUnreadParams;
    type Output = ();
}

#[derive(Debug)]
pub struct SessionsArchive;

impl Method for SessionsArchive {
    const NAME: &'static str = "sessions/archive";
    type Params = SessionsArchiveParams;
    type Output = ();
}

#[derive(Debug)]
pub struct SessionsPin;

impl Method for SessionsPin {
    const NAME: &'static str = "sessions/pin";
    type Params = SessionsPinParams;
    type Output = ();
}

#[derive(Debug)]
pub struct SessionsQueueCancel;

impl Method for SessionsQueueCancel {
    const NAME: &'static str = "sessions/queue/cancel";
    type Params = SessionsQueueCancelParams;
    type Output = ();
}

#[derive(Debug)]
pub struct SessionsQueueEdit;

impl Method for SessionsQueueEdit {
    const NAME: &'static str = "sessions/queue/edit";
    type Params = SessionsQueueEditParams;
    type Output = ();
}

#[derive(Debug)]
pub struct SessionsUndoPreview;

impl Method for SessionsUndoPreview {
    const NAME: &'static str = "sessions/undo/preview";
    type Params = SessionsUndoPreviewParams;
    type Output = UndoPreview;
}

#[derive(Debug)]
pub struct SessionsRevert;

impl Method for SessionsRevert {
    const NAME: &'static str = "sessions/revert";
    type Params = SessionsRevertParams;
    type Output = ();
}

#[derive(Debug)]
pub struct SessionsRename;

impl Method for SessionsRename {
    const NAME: &'static str = "sessions/rename";
    type Params = SessionsRenameParams;
    type Output = ();
}

#[derive(Debug)]
pub struct SessionsDelete;

impl Method for SessionsDelete {
    const NAME: &'static str = "sessions/delete";
    type Params = SessionParams;
    type Output = Deleted;
}

#[derive(Debug)]
pub struct SessionsStep;

impl Method for SessionsStep {
    const NAME: &'static str = "sessions/step";
    type Params = SessionsStepParams;
    type Output = String;
}

#[derive(Debug)]
pub struct SessionsBackgroundStop;

impl Method for SessionsBackgroundStop {
    const NAME: &'static str = "sessions/background/stop";
    type Params = SessionsBackgroundStopParams;
    type Output = ();
}

#[derive(Debug)]
pub struct SessionsChanges;

impl Method for SessionsChanges {
    const NAME: &'static str = "sessions/changes";
    type Params = SessionsChangesParams;
    type Output = Vec<FileDiff>;
}

#[derive(Debug)]
pub struct SessionsUncommitted;

impl Method for SessionsUncommitted {
    const NAME: &'static str = "sessions/uncommitted";
    type Params = SessionParams;
    type Output = Vec<FileDiff>;
}

#[derive(Debug)]
pub struct SessionsHistory;

impl Method for SessionsHistory {
    const NAME: &'static str = "sessions/history";
    type Params = SessionsHistoryParams;
    type Output = History;
}

#[derive(Debug)]
pub struct UploadsAdd;

impl Method for UploadsAdd {
    const NAME: &'static str = "uploads/add";
    type Params = UploadsAddParams;
    type Output = Attachment;
}

#[derive(Debug)]
pub struct UploadsRead;

impl Method for UploadsRead {
    const NAME: &'static str = "uploads/read";
    type Params = UploadsReadParams;
    type Output = String;
}

#[expect(
    clippy::struct_excessive_bools,
    reason = "each flag is a separate field that clients read"
)]
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, TS)]
pub struct Session {
    pub id: String,
    pub title: String,
    #[serde(flatten)]
    pub choice: ModelChoice,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub project: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub worktree_branch: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub pull_request: Option<PullRequest>,
    pub status: SessionStatus,
    pub is_unread: bool,
    #[serde(default, skip_serializing_if = "is_false")]
    pub is_archived: bool,
    #[serde(default, skip_serializing_if = "is_false")]
    pub is_archive_suggested: bool,
    #[serde(default, skip_serializing_if = "is_false")]
    pub is_pinned: bool,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub queued: Vec<QueuedMessage>,
    #[ts(type = "number")]
    pub updated_at_ms: u64,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(type = "number | null")]
    pub working_since_ms: Option<u64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub latest: Option<Latest>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub background: Vec<BackgroundTask>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub delay: Option<Delay>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub context: Option<ContextUsage>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, TS)]
pub struct BackgroundTask {
    pub id: String,
    pub title: String,
    #[ts(type = "number")]
    pub started_at_ms: u64,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(type = "number | null")]
    pub entry: Option<u64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub subagent: Option<String>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(tag = "kind", rename_all = "lowercase")]
pub enum Delay {
    Compacting,
    Retrying {
        #[serde(default, skip_serializing_if = "Option::is_none")]
        attempt: Option<u32>,
        #[serde(default, skip_serializing_if = "Option::is_none")]
        limit: Option<u32>,
    },
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, TS)]
pub struct ContextUsage {
    #[ts(type = "number")]
    pub used_tokens: u64,
    #[ts(type = "number")]
    pub window_tokens: u64,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(tag = "kind", rename_all = "lowercase")]
pub enum Latest {
    Step {
        #[serde(flatten)]
        step: Step,
    },
    Question {
        #[ts(type = "number")]
        entry: u64,
        questions: Vec<Question>,
    },
    Reply {
        text: String,
        changes: ChangeTotals,
    },
    Failure {
        message: String,
    },
}

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize, TS)]
pub struct ChangeTotals {
    pub files: u32,
    pub added: u32,
    pub removed: u32,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, TS)]
pub struct QueuedMessage {
    pub id: String,
    pub model: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub effort: Option<String>,
    #[serde(flatten)]
    pub draft: Draft,
}

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "lowercase")]
pub enum SendDelivery {
    #[default]
    Steer,
    Queue,
}

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "lowercase")]
pub enum SessionStatus {
    #[default]
    Idle,
    Working,
    Question,
    Failed,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, TS)]
pub struct ModelChoice {
    pub agent: Agent,
    pub model: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub effort: Option<String>,
}

#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize, TS)]
pub struct Draft {
    pub text: String,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub attachments: Vec<Attachment>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, TS)]
pub struct Attachment {
    pub id: String,
    pub name: String,
    pub media_type: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(tag = "kind", rename_all = "lowercase")]
pub enum Checkout {
    Current,
    Branch { name: String },
    Worktree,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
pub struct SessionsStartParams {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub key: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub project: Option<String>,
    pub checkout: Checkout,
    #[serde(flatten)]
    pub choice: ModelChoice,
    #[serde(flatten)]
    pub draft: Draft,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
pub struct SessionsSendParams {
    pub id: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub key: Option<String>,
    pub model: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub effort: Option<String>,
    #[serde(default)]
    pub delivery: SendDelivery,
    #[serde(flatten)]
    pub draft: Draft,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
pub struct SessionsAnswerParams {
    pub id: String,
    #[ts(type = "number")]
    pub entry: u64,
    pub answers: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
pub struct SessionParams {
    pub id: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
pub struct SessionsUnreadParams {
    pub id: String,
    pub unread: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
pub struct SessionsArchiveParams {
    pub id: String,
    pub archived: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
pub struct SessionsPinParams {
    pub id: String,
    pub pinned: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
pub struct SessionsQueueCancelParams {
    pub id: String,
    pub queued_id: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
pub struct SessionsQueueEditParams {
    pub id: String,
    pub queued_id: String,
    #[serde(flatten)]
    pub draft: Draft,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
pub struct SessionsRevertParams {
    pub id: String,
    pub paths: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
pub struct SessionsRenameParams {
    pub id: String,
    pub title: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
pub struct SessionsUndoParams {
    pub id: String,
    #[ts(type = "number")]
    pub turn: u64,
    pub scope: UndoScope,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
pub struct SessionsUndoPreviewParams {
    pub id: String,
    #[ts(type = "number")]
    pub turn: u64,
}

#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize, TS)]
pub struct UndoPreview {
    pub restored: Vec<String>,
    pub kept: Vec<String>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "lowercase")]
pub enum UndoScope {
    Messages,
    Everything,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
pub struct SessionsStepParams {
    pub id: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub subagent: Option<String>,
    #[ts(type = "number")]
    pub entry: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
pub struct SessionsBackgroundStopParams {
    pub id: String,
    pub task: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
pub struct SessionsChangesParams {
    pub id: String,
    #[ts(type = "number")]
    pub turn: u64,
}

#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize, TS)]
pub struct Deleted {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub kept_worktree: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
pub struct SessionsHistoryParams {
    pub id: String,
    #[ts(type = "number")]
    pub before: u64,
}

#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize, TS)]
pub struct History {
    pub entries: Vec<Entry>,
    pub turns: Vec<Turn>,
    #[serde(default, skip_serializing_if = "is_false")]
    pub has_earlier: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
pub struct UploadsAddParams {
    pub name: String,
    pub media_type: String,
    pub data: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, TS)]
pub struct UploadsReadParams {
    pub id: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, TS)]
pub struct FileChange {
    pub path: String,
    pub added: u32,
    pub removed: u32,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, TS)]
pub struct FileDiff {
    #[serde(flatten)]
    pub change: FileChange,
    pub diff: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, TS)]
pub struct Turn {
    #[ts(type = "number")]
    pub id: u64,
    #[ts(type = "number")]
    pub started_at_ms: u64,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub end: Option<TurnEnd>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub changes: Vec<FileChange>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub woken_by: Option<EndedTask>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, TS)]
pub struct EndedTask {
    pub title: String,
    pub status: StepStatus,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, TS)]
pub struct TurnEnd {
    #[ts(type = "number")]
    pub at_ms: u64,
    pub outcome: Outcome,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(tag = "kind", rename_all = "lowercase")]
pub enum Outcome {
    Done,
    Stopped,
    Failed { message: String },
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, TS)]
pub struct Entry {
    #[ts(type = "number")]
    pub id: u64,
    #[ts(type = "number")]
    pub turn: u64,
    #[serde(flatten)]
    pub body: EntryBody,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(tag = "kind", rename_all = "lowercase")]
pub enum EntryBody {
    Message {
        #[serde(flatten)]
        draft: Draft,
        is_read: bool,
    },
    Text {
        text: String,
    },
    Images {
        images: Vec<ShownImage>,
    },
    Step {
        #[serde(flatten)]
        step: Step,
    },
    Question {
        questions: Vec<Question>,
        #[serde(default, skip_serializing_if = "Vec::is_empty")]
        answers: Vec<String>,
        is_open: bool,
    },
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, TS)]
pub struct ShownImage {
    pub id: String,
    pub media_type: String,
    pub caption: String,
    pub width: u32,
    pub height: u32,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, TS)]
pub struct Step {
    pub action: Action,
    pub target: String,
    pub status: StepStatus,
    #[serde(default, skip_serializing_if = "is_zero")]
    pub added: u32,
    #[serde(default, skip_serializing_if = "is_zero")]
    pub removed: u32,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub subagent: Option<Subagent>,
    #[serde(default, skip_serializing_if = "is_false")]
    pub is_background: bool,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, TS)]
pub struct Subagent {
    pub id: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub role: Option<String>,
    #[ts(type = "number")]
    pub started_at_ms: u64,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(type = "number | null")]
    pub ended_at_ms: Option<u64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub doing: Option<Activity>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, TS)]
pub struct Activity {
    pub action: Action,
    pub target: String,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize, TS)]
#[serde(rename_all = "lowercase")]
pub enum Action {
    Run,
    Read,
    Edit,
    Search,
    Browse,
    Use,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "lowercase")]
pub enum StepStatus {
    Running,
    Done,
    Failed,
    Stopped,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, TS)]
pub struct Question {
    pub text: String,
    #[serde(default)]
    pub options: Vec<QuestionOption>,
    #[serde(default)]
    pub is_multiple: bool,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, TS)]
pub struct QuestionOption {
    pub label: String,
    #[serde(default, skip_serializing_if = "String::is_empty")]
    pub description: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(tag = "kind", rename_all = "lowercase")]
pub enum TranscriptEvent {
    Snapshot {
        entries: Vec<Entry>,
        turns: Vec<Turn>,
        #[serde(default, skip_serializing_if = "is_false")]
        has_earlier: bool,
    },
    Entry {
        entry: Entry,
    },
    Append {
        #[ts(type = "number")]
        id: u64,
        text: String,
    },
    Remove {
        #[ts(type = "number")]
        id: u64,
    },
    Turn {
        turn: Turn,
    },
}

#[expect(
    clippy::trivially_copy_pass_by_ref,
    reason = "serde calls skip_serializing_if with a reference"
)]
fn is_zero(count: &u32) -> bool {
    *count == 0
}

#[expect(
    clippy::trivially_copy_pass_by_ref,
    reason = "serde calls skip_serializing_if with a reference"
)]
fn is_false(value: &bool) -> bool {
    !*value
}

#[cfg(test)]
mod tests {
    use serde_json::json;

    use super::*;

    #[test]
    fn session_lists_its_model_choice_inline() {
        let session = Session {
            id: "s1".into(),
            title: "Fix rounding".into(),
            choice: ModelChoice {
                agent: Agent::Claude,
                model: "opus".into(),
                effort: Some("high".into()),
            },
            project: None,
            worktree_branch: None,
            pull_request: None,
            status: SessionStatus::Working,
            is_unread: false,
            is_archived: false,
            is_archive_suggested: false,
            is_pinned: false,
            queued: Vec::new(),
            updated_at_ms: 1,
            working_since_ms: Some(1),
            latest: Some(Latest::Failure {
                message: "out of credits".into(),
            }),
            background: Vec::new(),
            delay: None,
            context: None,
        };
        assert_eq!(
            serde_json::to_value(&session).unwrap(),
            json!({
                "id": "s1",
                "title": "Fix rounding",
                "agent": "claude",
                "model": "opus",
                "effort": "high",
                "status": "working",
                "is_unread": false,
                "updated_at_ms": 1,
                "working_since_ms": 1,
                "latest": {"kind": "failure", "message": "out of credits"}
            })
        );
    }

    #[test]
    fn entries_round_trip_through_their_flat_form() {
        let entry = Entry {
            id: 3,
            turn: 1,
            body: EntryBody::Step {
                step: Step {
                    action: Action::Edit,
                    target: "src/total.ts".into(),
                    status: StepStatus::Done,
                    added: 3,
                    removed: 0,
                    subagent: None,
                    is_background: false,
                },
            },
        };
        let value = serde_json::to_value(&entry).unwrap();
        assert_eq!(
            value,
            json!({"id": 3, "turn": 1, "kind": "step", "action": "edit", "target": "src/total.ts", "status": "done", "added": 3})
        );
        assert_eq!(serde_json::from_value::<Entry>(value).unwrap(), entry);
    }

    #[test]
    fn a_subagent_only_adds_a_field_to_its_step() {
        let step = Step {
            action: Action::Use,
            target: "Read the docs".into(),
            status: StepStatus::Running,
            added: 0,
            removed: 0,
            subagent: Some(Subagent {
                id: "a1".into(),
                role: None,
                started_at_ms: 1,
                ended_at_ms: None,
                doing: Some(Activity {
                    action: Action::Read,
                    target: "README.md".into(),
                }),
            }),
            is_background: false,
        };
        assert_eq!(
            serde_json::to_value(&step).unwrap(),
            json!({"action": "use", "target": "Read the docs", "status": "running", "subagent": {
                "id": "a1", "started_at_ms": 1, "doing": {"action": "read", "target": "README.md"}
            }})
        );
    }
}
