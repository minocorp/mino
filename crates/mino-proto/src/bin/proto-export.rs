use std::env;
use std::fmt::Write as _;
use std::fs;
use std::path::{Path, PathBuf};
use std::process::ExitCode;

use ts_rs::{Config, TS};

use mino_proto::{
    Action, Activity, Agent, AgentCatalog, AgentLimits, AgentsListParams, AlertKind,
    AlertsDisableParams, Attachment, BackgroundTask, ChangeTotals, Checkout, ContextUsage, Delay,
    Deleted, Draft, EndedTask, Endpoint, Entry, EntryBody, Event, FileChange, FileContent,
    FileDiff, FileList, FileMatch, FilesListParams, FilesReadParams, FilesRoot, FilesSearchParams,
    Folder, FoldersCreateParams, FoldersListParams, History, Host, InitializeParams,
    InitializeResult, JsonRpc, Latest, MIN_REVISION, MachineSettings, Model, ModelChoice,
    Notification, Outcome, Peer, Phone, Project, ProjectParams, ProjectsAddParams, PullRequest,
    PullRequestState, PushEnvironment, Question, QuestionOption, QueuedMessage, REVISION, Request,
    Response, RevisionRange, RpcError, SendDelivery, Session, SessionParams, SessionStatus,
    SessionsAnswerParams, SessionsArchiveParams, SessionsBackgroundStopParams,
    SessionsChangesParams, SessionsHistoryParams, SessionsPinParams, SessionsQueueCancelParams,
    SessionsQueueEditParams, SessionsRenameParams, SessionsRevertParams, SessionsSendParams,
    SessionsStartParams, SessionsStepParams, SessionsUndoParams, SessionsUndoPreviewParams,
    SessionsUnreadParams, SettingsChange, ShownImage, SlashCommand, Status, Step, StepStatus,
    Subagent, Subfolder, SubscribeParams, SubscribeResult, TAILNET_PORT, TailscaleEnableParams,
    TailscaleState, TailscaleStatus, Terminal, TerminalEvent, TerminalParams, TerminalSize,
    TerminalsListParams, TerminalsOpenParams, TerminalsResizeParams, TerminalsWriteParams, Topic,
    TranscriptEvent, Turn, TurnEnd, UnavailableReason, UndoPreview, UndoScope, UnsubscribeParams,
    UploadsAddParams, UploadsReadParams, UsageLimit,
};

fn main() -> ExitCode {
    let args: Vec<String> = env::args().skip(1).collect();
    let is_check = args.iter().any(|arg| arg == "--check");
    let out = args
        .iter()
        .find(|arg| !arg.starts_with("--"))
        .map_or_else(default_dir, PathBuf::from);
    match run(&out, is_check) {
        Ok(()) => ExitCode::SUCCESS,
        Err(err) => {
            eprintln!("{err}");
            ExitCode::FAILURE
        }
    }
}

fn default_dir() -> PathBuf {
    Path::new(env!("CARGO_MANIFEST_DIR")).join("../../packages/proto/src/generated")
}

fn run(dir: &Path, is_check: bool) -> Result<(), String> {
    let target = dir.join("index.ts");
    let content = render();
    if is_check {
        let current = fs::read_to_string(&target).unwrap_or_default();
        if current != content {
            return Err(format!(
                "{} is out of date, run mise run proto",
                target.display()
            ));
        }
        return Ok(());
    }
    fs::create_dir_all(dir).map_err(|err| format!("failed to create output directory: {err}"))?;
    fs::write(&target, content)
        .map_err(|err| format!("failed to write {}: {err}", target.display()))
}

fn render() -> String {
    let cfg = Config::default();
    let mut out = String::new();
    let _ = write!(
        out,
        "export const REVISION = {REVISION} as const;\nexport const MIN_REVISION = {MIN_REVISION} as const;\nexport const TAILNET_PORT = {TAILNET_PORT} as const;\nexport const EVENT = \"event\" as const;\n\n"
    );
    for decl in core_decls(&cfg).into_iter().chain(session_decls(&cfg)) {
        out.push_str("export ");
        out.push_str(&decl);
        out.push_str("\n\n");
    }
    out.push_str(METHOD_MAP);
    out
}

fn core_decls(cfg: &Config) -> Vec<String> {
    vec![
        Agent::decl(cfg),
        AgentCatalog::decl(cfg),
        AgentsListParams::decl(cfg),
        Model::decl(cfg),
        SlashCommand::decl(cfg),
        Peer::decl(cfg),
        InitializeParams::decl(cfg),
        InitializeResult::decl(cfg),
        RevisionRange::decl(cfg),
        Topic::decl(cfg),
        SubscribeParams::decl(cfg),
        SubscribeResult::decl(cfg),
        UnsubscribeParams::decl(cfg),
        Event::decl(cfg),
        Status::decl(cfg),
        AgentLimits::decl(cfg),
        UsageLimit::decl(cfg),
        MachineSettings::decl(cfg),
        SettingsChange::decl(cfg),
        TailscaleStatus::decl(cfg),
        TailscaleState::decl(cfg),
        TailscaleEnableParams::decl(cfg),
        Phone::decl(cfg),
        PushEnvironment::decl(cfg),
        AlertKind::decl(cfg),
        AlertsDisableParams::decl(cfg),
        Host::decl(cfg),
        Endpoint::decl(cfg),
        Project::decl(cfg),
        ProjectsAddParams::decl(cfg),
        ProjectParams::decl(cfg),
        FoldersListParams::decl(cfg),
        FoldersCreateParams::decl(cfg),
        Folder::decl(cfg),
        Subfolder::decl(cfg),
        FilesSearchParams::decl(cfg),
        FilesRoot::decl(cfg),
        FileMatch::decl(cfg),
        FilesListParams::decl(cfg),
        FileList::decl(cfg),
        FilesReadParams::decl(cfg),
        FileContent::decl(cfg),
        UnavailableReason::decl(cfg),
        JsonRpc::decl(cfg),
        Request::decl(cfg),
        Notification::decl(cfg),
        Response::decl(cfg),
        RpcError::decl(cfg),
        Terminal::decl(cfg),
        TerminalSize::decl(cfg),
        TerminalsOpenParams::decl(cfg),
        TerminalsListParams::decl(cfg),
        TerminalParams::decl(cfg),
        TerminalsWriteParams::decl(cfg),
        TerminalsResizeParams::decl(cfg),
        TerminalEvent::decl(cfg),
    ]
}

fn session_decls(cfg: &Config) -> Vec<String> {
    vec![
        Session::decl(cfg),
        BackgroundTask::decl(cfg),
        Delay::decl(cfg),
        ContextUsage::decl(cfg),
        PullRequest::decl(cfg),
        PullRequestState::decl(cfg),
        QueuedMessage::decl(cfg),
        Latest::decl(cfg),
        ChangeTotals::decl(cfg),
        SendDelivery::decl(cfg),
        SessionStatus::decl(cfg),
        ModelChoice::decl(cfg),
        Draft::decl(cfg),
        Attachment::decl(cfg),
        Checkout::decl(cfg),
        SessionsStartParams::decl(cfg),
        SessionsSendParams::decl(cfg),
        SessionsAnswerParams::decl(cfg),
        SessionParams::decl(cfg),
        SessionsUnreadParams::decl(cfg),
        SessionsArchiveParams::decl(cfg),
        SessionsPinParams::decl(cfg),
        SessionsQueueCancelParams::decl(cfg),
        SessionsQueueEditParams::decl(cfg),
        SessionsRevertParams::decl(cfg),
        SessionsRenameParams::decl(cfg),
        SessionsUndoParams::decl(cfg),
        SessionsUndoPreviewParams::decl(cfg),
        UndoPreview::decl(cfg),
        UndoScope::decl(cfg),
        SessionsStepParams::decl(cfg),
        SessionsBackgroundStopParams::decl(cfg),
        SessionsChangesParams::decl(cfg),
        Deleted::decl(cfg),
        SessionsHistoryParams::decl(cfg),
        History::decl(cfg),
        UploadsAddParams::decl(cfg),
        UploadsReadParams::decl(cfg),
        FileChange::decl(cfg),
        FileDiff::decl(cfg),
        Turn::decl(cfg),
        TurnEnd::decl(cfg),
        EndedTask::decl(cfg),
        Outcome::decl(cfg),
        Entry::decl(cfg),
        EntryBody::decl(cfg),
        ShownImage::decl(cfg),
        Step::decl(cfg),
        Subagent::decl(cfg),
        Activity::decl(cfg),
        Action::decl(cfg),
        StepStatus::decl(cfg),
        Question::decl(cfg),
        QuestionOption::decl(cfg),
        TranscriptEvent::decl(cfg),
    ]
}

const METHOD_MAP: &str = r#"export interface MethodMap {
  "initialize": { params: InitializeParams; output: InitializeResult };
  "ping": { params: null; output: string };
  "subscribe": { params: SubscribeParams; output: SubscribeResult };
  "unsubscribe": { params: UnsubscribeParams; output: null };
  "daemon/status": { params: null; output: Status };
  "daemon/stop": { params: null; output: null };
  "hosts/list": { params: null; output: Array<Host> };
  "tailscale/enable": { params: TailscaleEnableParams; output: TailscaleStatus };
  "tailscale/disable": { params: null; output: TailscaleStatus };
  "settings/update": { params: SettingsChange; output: MachineSettings };
  "alerts/enable": { params: Phone; output: null };
  "alerts/disable": { params: AlertsDisableParams; output: null };
  "agents/list": { params: AgentsListParams; output: Array<AgentCatalog> };
  "projects/add": { params: ProjectsAddParams; output: Project };
  "projects/remove": { params: ProjectParams; output: null };
  "projects/branches": { params: ProjectParams; output: Array<string> };
  "folders/list": { params: FoldersListParams; output: Folder };
  "folders/create": { params: FoldersCreateParams; output: Folder };
  "files/search": { params: FilesSearchParams; output: Array<FileMatch> };
  "files/list": { params: FilesListParams; output: FileList };
  "files/read": { params: FilesReadParams; output: FileContent };
  "uploads/add": { params: UploadsAddParams; output: Attachment };
  "uploads/read": { params: UploadsReadParams; output: string };
  "pull_requests/check": { params: null; output: null };
  "sessions/start": { params: SessionsStartParams; output: Session };
  "sessions/send": { params: SessionsSendParams; output: null };
  "sessions/answer": { params: SessionsAnswerParams; output: null };
  "sessions/stop": { params: SessionParams; output: Draft };
  "sessions/undo": { params: SessionsUndoParams; output: Draft };
  "sessions/undo/preview": { params: SessionsUndoPreviewParams; output: UndoPreview };
  "sessions/read": { params: SessionParams; output: null };
  "sessions/unread": { params: SessionsUnreadParams; output: null };
  "sessions/archive": { params: SessionsArchiveParams; output: null };
  "sessions/pin": { params: SessionsPinParams; output: null };
  "sessions/queue/cancel": { params: SessionsQueueCancelParams; output: null };
  "sessions/queue/edit": { params: SessionsQueueEditParams; output: null };
  "sessions/revert": { params: SessionsRevertParams; output: null };
  "sessions/rename": { params: SessionsRenameParams; output: null };
  "sessions/delete": { params: SessionParams; output: Deleted };
  "sessions/step": { params: SessionsStepParams; output: string };
  "sessions/background/stop": { params: SessionsBackgroundStopParams; output: null };
  "sessions/history": { params: SessionsHistoryParams; output: History };
  "sessions/changes": { params: SessionsChangesParams; output: Array<FileDiff> };
  "sessions/uncommitted": { params: SessionParams; output: Array<FileDiff> };
  "terminals/open": { params: TerminalsOpenParams; output: Terminal };
  "terminals/list": { params: TerminalsListParams; output: Array<Terminal> };
  "terminals/write": { params: TerminalsWriteParams; output: null };
  "terminals/resize": { params: TerminalsResizeParams; output: null };
  "terminals/close": { params: TerminalParams; output: null };
}

export type MethodName = keyof MethodMap;
"#;
