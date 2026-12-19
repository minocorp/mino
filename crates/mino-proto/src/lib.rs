mod agent;
mod connection;
mod host;
mod project;
mod rpc;
mod session;
mod terminal;
#[cfg(test)]
mod typescript;

pub use agent::{Agent, AgentCatalog, AgentsList, AgentsListParams, Model, SlashCommand};
pub use connection::{
    Event, Initialize, InitializeParams, InitializeResult, Peer, Ping, RevisionRange, Subscribe,
    SubscribeParams, SubscribeResult, Topic, Unsubscribe, UnsubscribeParams,
};
pub use host::{
    DaemonStatus, DaemonStop, Endpoint, Host, HostsList, MachineSettings, SettingsChange,
    SettingsUpdate, Status, TailscaleDisable, TailscaleEnable, TailscaleEnableParams,
    TailscaleState, TailscaleStatus,
};
pub use project::{
    FileMatch, FilesRoot, FilesSearch, FilesSearchParams, Folder, FoldersCreate,
    FoldersCreateParams, FoldersList, FoldersListParams, Project, ProjectParams, ProjectsAdd,
    ProjectsAddParams, ProjectsBranches, Subfolder,
};
pub use rpc::{EVENT, JsonRpc, Method, Notification, Request, Response, RpcError};
pub use session::{
    Action, Attachment, Checkout, Deleted, Draft, Entry, EntryBody, FileChange, FileDiff, History,
    ModelChoice, Outcome, Question, QuestionOption, Session, SessionParams, SessionStatus,
    SessionsAnswer, SessionsAnswerParams, SessionsChanges, SessionsChangesParams, SessionsDelete,
    SessionsHistory, SessionsHistoryParams, SessionsRead, SessionsRename, SessionsRenameParams,
    SessionsSend, SessionsSendParams, SessionsStart, SessionsStartParams, SessionsStep,
    SessionsStepParams, SessionsStop, SessionsUncommitted, SessionsUndo, SessionsUndoParams, Step,
    StepStatus, TranscriptEvent, Turn, TurnEnd, UndoScope, UploadsAdd, UploadsAddParams,
    UploadsRead, UploadsReadParams,
};
pub use terminal::{
    Terminal, TerminalEvent, TerminalParams, TerminalSize, TerminalsClose, TerminalsList,
    TerminalsListParams, TerminalsOpen, TerminalsOpenParams, TerminalsResize,
    TerminalsResizeParams, TerminalsWrite, TerminalsWriteParams,
};

pub const REVISION: u32 = 1;
pub const MIN_REVISION: u32 = 1;
pub const TAILNET_PORT: u16 = 6466;
pub const MAX_LINE_BYTES: usize = 16 * 1024 * 1024;
