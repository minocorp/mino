use mino_client::{
    Asked, Attention, Ending, InboxItem, InboxSection, LinkState, Message, OpenQuestion, Row,
    StepGroup, StepRow, StepSummary, TurnOutline, WorkBlock, WorkLabel,
};
use mino_proto::{
    Action, Activity, Agent, AgentCatalog, AgentLimits, AlertKind, Attachment, BackgroundTask,
    ChangeTotals, Checkout, ContextUsage, Delay, Deleted, Draft, EndedTask, FileChange, FileMatch,
    FilesRoot, Folder, Latest, MachineSettings, Model, ModelChoice, Phone, Project, PullRequest,
    PullRequestState, PushEnvironment, Question, QuestionOption, QueuedMessage, SendDelivery,
    Session, SessionStatus, SettingsChange, ShownImage, SlashCommand, Step, StepStatus, Subagent,
    Subfolder, TailscaleState, Terminal, UndoPreview, UndoScope, UsageLimit,
};

#[derive(Debug, Clone, PartialEq, Eq, uniffi::Record)]
pub struct Home {
    pub computers: Vec<Computer>,
    pub sections: Vec<InboxSection>,
    pub archived: Vec<InboxItem>,
}

#[derive(Debug, Clone, PartialEq, Eq, uniffi::Record)]
pub struct Computer {
    pub id: String,
    pub name: String,
    pub os: Option<String>,
    pub is_local: bool,
    pub state: LinkState,
    pub seen_at_ms: u64,
    pub working: u32,
    pub projects: Vec<Project>,
    pub agents: Vec<AgentCatalog>,
    pub limits: Vec<AgentLimits>,
}

#[derive(Debug, Clone, PartialEq, Eq, uniffi::Record)]
pub struct TranscriptUpdate {
    pub turns: Vec<TurnOutline>,
    pub removed: Vec<u64>,
    pub has_earlier: bool,
}

#[derive(Debug, Clone, PartialEq, Eq, uniffi::Record)]
pub struct StartRequest {
    pub key: String,
    pub project: Option<String>,
    pub checkout: Checkout,
    pub choice: ModelChoice,
    pub draft: Draft,
}

#[uniffi::remote(Enum)]
pub enum LinkState {
    Connecting,
    Connected,
    Offline,
    NotOwner,
    Outdated,
}

#[uniffi::remote(Enum)]
pub enum Attention {
    NeedsYou,
    Working,
    Idle,
}

#[uniffi::remote(Record)]
pub struct InboxSection {
    pub attention: Attention,
    pub items: Vec<InboxItem>,
}

#[uniffi::remote(Record)]
pub struct InboxItem {
    pub host: String,
    pub host_name: String,
    pub is_offline: bool,
    pub project: Option<String>,
    pub session: Session,
}

#[uniffi::remote(Record)]
pub struct Session {
    pub id: String,
    pub title: String,
    pub choice: ModelChoice,
    pub project: Option<String>,
    pub worktree_branch: Option<String>,
    pub pull_request: Option<PullRequest>,
    pub status: SessionStatus,
    pub is_unread: bool,
    pub is_archived: bool,
    pub is_archive_suggested: bool,
    pub is_pinned: bool,
    pub queued: Vec<QueuedMessage>,
    pub updated_at_ms: u64,
    pub working_since_ms: Option<u64>,
    pub latest: Option<Latest>,
    pub background: Vec<BackgroundTask>,
    pub delay: Option<Delay>,
    pub context: Option<ContextUsage>,
}

#[uniffi::remote(Record)]
pub struct BackgroundTask {
    pub id: String,
    pub title: String,
    pub started_at_ms: u64,
    pub entry: Option<u64>,
    pub subagent: Option<String>,
}

#[uniffi::remote(Enum)]
pub enum Delay {
    Compacting,
    Retrying {
        attempt: Option<u32>,
        limit: Option<u32>,
    },
}

#[uniffi::remote(Record)]
pub struct ContextUsage {
    pub used_tokens: u64,
    pub window_tokens: u64,
}

#[uniffi::remote(Record)]
pub struct Phone {
    pub key: String,
    pub device: String,
    pub environment: PushEnvironment,
    pub kinds: Vec<AlertKind>,
}

#[uniffi::remote(Enum)]
pub enum PushEnvironment {
    Development,
    Production,
}

#[uniffi::remote(Enum)]
pub enum AlertKind {
    Needed,
    Finished,
}

#[uniffi::remote(Record)]
pub struct AgentLimits {
    pub agent: Agent,
    pub limits: Vec<UsageLimit>,
}

#[uniffi::remote(Record)]
pub struct UsageLimit {
    pub window_mins: u32,
    pub used_percent: u32,
    pub resets_at_ms: Option<u64>,
}

#[uniffi::remote(Record)]
pub struct PullRequest {
    pub number: u32,
    pub url: String,
    pub state: PullRequestState,
}

#[uniffi::remote(Enum)]
pub enum PullRequestState {
    Draft,
    Open,
    Merged,
    Closed,
}

#[uniffi::remote(Enum)]
pub enum Latest {
    Step {
        step: Step,
    },
    Question {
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

#[uniffi::remote(Record)]
pub struct ChangeTotals {
    pub files: u32,
    pub added: u32,
    pub removed: u32,
}

#[uniffi::remote(Enum)]
pub enum SendDelivery {
    Steer,
    Queue,
}

#[uniffi::remote(Record)]
pub struct QueuedMessage {
    pub id: String,
    pub model: String,
    pub effort: Option<String>,
    pub draft: Draft,
}

#[uniffi::remote(Enum)]
pub enum SessionStatus {
    Idle,
    Working,
    Question,
    Failed,
}

#[uniffi::remote(Record)]
pub struct Terminal {
    pub id: String,
    pub session: String,
    pub number: u32,
}

#[uniffi::remote(Record)]
pub struct ModelChoice {
    pub agent: Agent,
    pub model: String,
    pub effort: Option<String>,
}

#[uniffi::remote(Enum)]
pub enum Agent {
    Claude,
    Codex,
    Antigravity,
}

#[uniffi::remote(Record)]
pub struct AgentCatalog {
    pub agent: Agent,
    pub name: String,
    pub models: Vec<Model>,
    pub commands: Vec<SlashCommand>,
    pub error: Option<String>,
}

#[uniffi::remote(Record)]
pub struct Model {
    pub id: String,
    pub name: String,
    pub efforts: Vec<String>,
    pub default_effort: Option<String>,
    pub is_default: bool,
}

#[uniffi::remote(Record)]
pub struct SlashCommand {
    pub name: String,
    pub description: String,
}

#[uniffi::remote(Record)]
pub struct Project {
    pub id: String,
    pub name: String,
    pub path: String,
    pub branch: Option<String>,
}

#[uniffi::remote(Enum)]
pub enum Checkout {
    Current,
    Branch { name: String },
    Worktree,
}

#[uniffi::remote(Record)]
pub struct Draft {
    pub text: String,
    pub attachments: Vec<Attachment>,
}

#[uniffi::remote(Record)]
pub struct Attachment {
    pub id: String,
    pub name: String,
    pub media_type: String,
}

#[uniffi::remote(Record)]
pub struct FileChange {
    pub path: String,
    pub added: u32,
    pub removed: u32,
}

#[uniffi::remote(Record)]
pub struct Step {
    pub action: Action,
    pub target: String,
    pub status: StepStatus,
    pub added: u32,
    pub removed: u32,
    pub subagent: Option<Subagent>,
    pub is_background: bool,
}

#[uniffi::remote(Record)]
pub struct Subagent {
    pub id: String,
    pub role: Option<String>,
    pub started_at_ms: u64,
    pub ended_at_ms: Option<u64>,
    pub doing: Option<Activity>,
}

#[uniffi::remote(Record)]
pub struct Activity {
    pub action: Action,
    pub target: String,
}

#[uniffi::remote(Enum)]
pub enum Action {
    Run,
    Read,
    Edit,
    Search,
    Browse,
    Use,
}

#[uniffi::remote(Enum)]
pub enum StepStatus {
    Running,
    Done,
    Failed,
    Stopped,
}

#[uniffi::remote(Record)]
pub struct Question {
    pub text: String,
    pub options: Vec<QuestionOption>,
    pub is_multiple: bool,
}

#[uniffi::remote(Record)]
pub struct QuestionOption {
    pub label: String,
    pub description: String,
}

#[uniffi::remote(Record)]
pub struct TurnOutline {
    pub id: u64,
    pub started_at_ms: u64,
    pub woken_by: Option<EndedTask>,
    pub rows: Vec<Row>,
    pub waiting: Vec<Message>,
    pub running: Option<StepRow>,
    pub question: Option<OpenQuestion>,
    pub ending: Option<Ending>,
    pub shows_stopped: bool,
    pub changes: Vec<FileChange>,
}

#[uniffi::remote(Record)]
pub struct EndedTask {
    pub title: String,
    pub status: StepStatus,
}

#[uniffi::remote(Enum)]
pub enum Row {
    Message {
        message: Message,
        opens_turn: bool,
    },
    Text {
        id: u64,
        text: String,
    },
    Steps {
        id: u64,
        groups: Vec<StepGroup>,
    },
    Agents {
        id: u64,
        steps: Vec<StepRow>,
    },
    Images {
        id: u64,
        images: Vec<ShownImage>,
    },
    Asked {
        id: u64,
        answered: Vec<Asked>,
    },
    Work {
        id: u64,
        label: WorkLabel,
        blocks: Vec<WorkBlock>,
    },
}

#[uniffi::remote(Record)]
pub struct ShownImage {
    pub id: String,
    pub media_type: String,
    pub caption: String,
    pub width: u32,
    pub height: u32,
}

#[uniffi::remote(Enum)]
pub enum WorkBlock {
    Text { id: u64, text: String },
    Steps { id: u64, groups: Vec<StepGroup> },
    Agents { id: u64, steps: Vec<StepRow> },
}

#[uniffi::remote(Enum)]
pub enum StepGroup {
    Single { step: StepRow },
    Looked { id: u64, steps: Vec<StepRow> },
}

#[uniffi::remote(Record)]
pub struct StepRow {
    pub id: u64,
    pub step: Step,
}

#[uniffi::remote(Record)]
pub struct Message {
    pub id: u64,
    pub draft: Draft,
}

#[uniffi::remote(Record)]
pub struct Asked {
    pub question: String,
    pub answer: Option<String>,
}

#[uniffi::remote(Record)]
pub struct OpenQuestion {
    pub entry: u64,
    pub questions: Vec<Question>,
}

#[uniffi::remote(Enum)]
pub enum WorkLabel {
    Summary { summary: StepSummary },
    Worked { duration_ms: u64 },
    Stopped,
}

#[uniffi::remote(Record)]
pub struct StepSummary {
    pub edited: u32,
    pub ran: u32,
    pub read: u32,
    pub searched: u32,
    pub browsed: u32,
    pub used: u32,
    pub delegated: u32,
}

#[uniffi::remote(Enum)]
pub enum Ending {
    Done { duration_ms: u64 },
    Stopped,
    Failed { message: String },
}

#[uniffi::remote(Record)]
pub struct Folder {
    pub path: String,
    pub label: String,
    pub parent: Option<String>,
    pub is_home: bool,
    pub folders: Vec<Subfolder>,
}

#[uniffi::remote(Record)]
pub struct Subfolder {
    pub name: String,
    pub path: String,
    pub is_git: bool,
}

#[uniffi::remote(Enum)]
pub enum FilesRoot {
    Project { id: String },
    Session { id: String },
}

#[uniffi::remote(Record)]
pub struct FileMatch {
    pub path: String,
    pub is_folder: bool,
}

#[uniffi::remote(Record)]
pub struct Deleted {
    pub kept_worktree: Option<String>,
}

#[uniffi::remote(Record)]
pub struct UndoPreview {
    pub restored: Vec<String>,
    pub kept: Vec<String>,
}

#[uniffi::remote(Enum)]
pub enum UndoScope {
    Messages,
    Everything,
}

#[uniffi::remote(Record)]
pub struct MachineSettings {
    pub keep_awake: bool,
    pub start_at_login: bool,
}

#[uniffi::remote(Record)]
pub struct SettingsChange {
    pub keep_awake: Option<bool>,
    pub start_at_login: Option<bool>,
}

#[uniffi::remote(Enum)]
pub enum TailscaleState {
    Off,
    Serving,
    Unavailable,
    Unknown,
}
