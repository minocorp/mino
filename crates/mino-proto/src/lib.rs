mod agent;
mod alert;
mod connection;
mod host;
mod project;
mod pull_request;
mod rpc;
mod session;
mod terminal;

pub use agent::{Agent, AgentCatalog, AgentsList, AgentsListParams, Model, SlashCommand};
pub use alert::{
    AlertKind, AlertsDisable, AlertsDisableParams, AlertsEnable, Phone, PushEnvironment,
};
pub use connection::{
    Event, Initialize, InitializeParams, InitializeResult, Peer, Ping, RevisionRange, Subscribe,
    SubscribeParams, SubscribeResult, Topic, Unsubscribe, UnsubscribeParams,
};
pub use host::{
    AgentLimits, DaemonStatus, DaemonStop, Endpoint, Host, HostsList, MachineSettings,
    SettingsChange, SettingsUpdate, Status, TailscaleDisable, TailscaleEnable,
    TailscaleEnableParams, TailscaleState, TailscaleStatus, UsageLimit,
};
pub use project::{
    FileContent, FileList, FileMatch, FilesList, FilesListParams, FilesRead, FilesReadParams,
    FilesRoot, FilesSearch, FilesSearchParams, Folder, FoldersCreate, FoldersCreateParams,
    FoldersList, FoldersListParams, Project, ProjectParams, ProjectsAdd, ProjectsAddParams,
    ProjectsBranches, ProjectsRemove, Subfolder, UnavailableReason,
};
pub use pull_request::{PullRequest, PullRequestState, PullRequestsCheck};
pub use rpc::{EVENT, JsonRpc, Method, Notification, Request, Response, RpcError};
pub use session::{
    Action, Activity, Attachment, BackgroundTask, ChangeTotals, Checkout, ContextUsage, Delay,
    Deleted, Draft, EndedTask, Entry, EntryBody, FileChange, FileDiff, History, Latest,
    ModelChoice, Outcome, Question, QuestionOption, QueuedMessage, SendDelivery, Session,
    SessionParams, SessionStatus, SessionsAnswer, SessionsAnswerParams, SessionsArchive,
    SessionsArchiveParams, SessionsBackgroundStop, SessionsBackgroundStopParams, SessionsChanges,
    SessionsChangesParams, SessionsDelete, SessionsHistory, SessionsHistoryParams, SessionsPin,
    SessionsPinParams, SessionsQueueCancel, SessionsQueueCancelParams, SessionsQueueEdit,
    SessionsQueueEditParams, SessionsRead, SessionsRename, SessionsRenameParams, SessionsRevert,
    SessionsRevertParams, SessionsSend, SessionsSendParams, SessionsStart, SessionsStartParams,
    SessionsStep, SessionsStepParams, SessionsStop, SessionsUncommitted, SessionsUndo,
    SessionsUndoParams, SessionsUndoPreview, SessionsUndoPreviewParams, SessionsUnread,
    SessionsUnreadParams, ShownImage, Step, StepStatus, Subagent, TranscriptEvent, Turn, TurnEnd,
    UndoPreview, UndoScope, UploadsAdd, UploadsAddParams, UploadsRead, UploadsReadParams,
};
pub use terminal::{
    Terminal, TerminalEvent, TerminalParams, TerminalSize, TerminalsClose, TerminalsList,
    TerminalsListParams, TerminalsOpen, TerminalsOpenParams, TerminalsResize,
    TerminalsResizeParams, TerminalsWrite, TerminalsWriteParams,
};

pub const REVISION: u32 = 2;
pub const MIN_REVISION: u32 = 2;
pub const TAILNET_PORT: u16 = 6466;
pub const MAX_LINE_BYTES: usize = 16 * 1024 * 1024;
