export const REVISION = 2 as const;
export const MIN_REVISION = 2 as const;
export const TAILNET_PORT = 6466 as const;
export const EVENT = "event" as const;

export type Agent = "claude" | "codex" | "antigravity";

export type AgentCatalog = { agent: Agent, name: string, models: Array<Model>, commands: Array<SlashCommand>, error?: string | null, };

export type AgentsListParams = { project?: string | null, };

export type Model = { id: string, name: string, efforts: Array<string>, default_effort?: string | null, is_default: boolean, };

export type SlashCommand = { name: string, description: string, };

export type Peer = { name: string, version: string, };

export type InitializeParams = { client: Peer, revision: number, };

export type InitializeResult = { revision: number, daemon: Peer, };

export type RevisionRange = { min: number, max: number, };

export type Topic = "daemon" | "projects" | "sessions" | "settings" | { "session": string } | { "subagent": { session: string, id: string, } } | { "terminal": string };

export type SubscribeParams = { topic: Topic, };

export type SubscribeResult = { subscription: number, value: unknown, };

export type UnsubscribeParams = { subscription: number, };

export type Event = { subscription: number, value: unknown, };

export type Status = { version: string, pid: number, started_at_secs: number, clients: number, tailscale: TailscaleStatus, is_isolated: boolean, limits?: Array<AgentLimits>, };

export type AgentLimits = { agent: Agent, limits: Array<UsageLimit>, };

export type UsageLimit = { window_mins: number, used_percent: number, resets_at_ms?: number | null, };

export type MachineSettings = { keep_awake: boolean, start_at_login: boolean, };

export type SettingsChange = { keep_awake?: boolean | null, start_at_login?: boolean | null, };

export type TailscaleStatus = { state: TailscaleState, owners: Array<string>, addresses?: Array<string>, error?: string | null, };

export type TailscaleState = "off" | "serving" | "unavailable" | "unknown";

export type TailscaleEnableParams = { owners?: Array<string> | null, };

export type Phone = { key: string, device: string, environment: PushEnvironment, kinds: Array<AlertKind>, };

export type PushEnvironment = "development" | "production";

export type AlertKind = "needed" | "finished";

export type AlertsDisableParams = { key: string, };

export type Host = { node: string, name: string, os: string, self: boolean, endpoints: Array<Endpoint>, };

export type Endpoint = { "kind": "tailnet", address: string, } | { "kind": "unknown" };

export type Project = { id: string, name: string, path: string, branch?: string | null, };

export type ProjectsAddParams = { path: string, };

export type ProjectParams = { id: string, };

export type FoldersListParams = { path?: string | null, };

export type FoldersCreateParams = { parent: string, name: string, };

export type Folder = { path: string, label: string, parent?: string | null, is_home: boolean, folders: Array<Subfolder>, };

export type Subfolder = { name: string, path: string, is_git: boolean, };

export type FilesSearchParams = { root: FilesRoot, query: string, };

export type FilesRoot = { "kind": "project", id: string, } | { "kind": "session", id: string, };

export type FileMatch = { path: string, is_folder: boolean, };

export type FilesListParams = { root: FilesRoot, };

export type FileList = { folder: string, paths: Array<string>, is_truncated: boolean, };

export type FilesReadParams = { root: FilesRoot, path: string, };

export type FileContent = { "kind": "text", text: string, } | { "kind": "image", media_type: string, base64: string, } | { "kind": "unavailable", reason: UnavailableReason, };

export type UnavailableReason = "missing" | "outside" | "folder" | "binary" | "too_large";

export type JsonRpc = "2.0";

export type Request = { jsonrpc: JsonRpc, id: number, method: string, params?: unknown, };

export type Notification = { jsonrpc: JsonRpc, method: string, params?: unknown, };

export type Response = { jsonrpc: JsonRpc, id: number | null, result?: unknown, error?: RpcError | null, };

export type RpcError = { code: number, message: string, data?: unknown, };

export type Terminal = { id: string, session: string, number: number, };

export type TerminalSize = { cols: number, rows: number, };

export type TerminalsOpenParams = { session: string, size: TerminalSize, };

export type TerminalsListParams = { session: string, };

export type TerminalParams = { id: string, };

export type TerminalsWriteParams = { id: string, data: string, };

export type TerminalsResizeParams = { id: string, size: TerminalSize, };

export type TerminalEvent = { "kind": "snapshot", data: string, } | { "kind": "output", data: string, } | { "kind": "exited" };

export type Session = { id: string, title: string, project?: string | null, worktree_branch?: string | null, pull_request?: PullRequest | null, status: SessionStatus, is_unread: boolean, is_archived?: boolean, is_archive_suggested?: boolean, is_pinned?: boolean, queued?: Array<QueuedMessage>, updated_at_ms: number, working_since_ms?: number | null, latest?: Latest | null, background?: Array<BackgroundTask>, delay?: Delay | null, context?: ContextUsage | null, agent: Agent, model: string, effort?: string | null, };

export type BackgroundTask = { id: string, title: string, started_at_ms: number, entry?: number | null, subagent?: string | null, };

export type Delay = { "kind": "compacting" } | { "kind": "retrying", attempt?: number | null, limit?: number | null, };

export type ContextUsage = { used_tokens: number, window_tokens: number, };

export type PullRequest = { number: number, url: string, state: PullRequestState, };

export type PullRequestState = "draft" | "open" | "merged" | "closed";

export type QueuedMessage = { id: string, model: string, effort?: string | null, text: string, attachments?: Array<Attachment>, };

export type Latest = { "kind": "step", action: Action, target: string, status: StepStatus, added?: number, removed?: number, subagent?: Subagent | null, is_background?: boolean, } | { "kind": "question", entry: number, questions: Array<Question>, } | { "kind": "reply", text: string, changes: ChangeTotals, } | { "kind": "failure", message: string, };

export type ChangeTotals = { files: number, added: number, removed: number, };

export type SendDelivery = "steer" | "queue";

export type SessionStatus = "idle" | "working" | "question" | "failed";

export type ModelChoice = { agent: Agent, model: string, effort?: string | null, };

export type Draft = { text: string, attachments?: Array<Attachment>, };

export type Attachment = { id: string, name: string, media_type: string, };

export type Checkout = { "kind": "current" } | { "kind": "branch", name: string, } | { "kind": "worktree" };

export type SessionsStartParams = { key?: string, project?: string | null, checkout: Checkout, agent: Agent, model: string, effort?: string | null, text: string, attachments?: Array<Attachment>, };

export type SessionsSendParams = { id: string, key?: string, model: string, effort?: string | null, delivery: SendDelivery, text: string, attachments?: Array<Attachment>, };

export type SessionsAnswerParams = { id: string, entry: number, answers: Array<string>, };

export type SessionParams = { id: string, };

export type SessionsUnreadParams = { id: string, unread: boolean, };

export type SessionsArchiveParams = { id: string, archived: boolean, };

export type SessionsPinParams = { id: string, pinned: boolean, };

export type SessionsQueueCancelParams = { id: string, queued_id: string, };

export type SessionsQueueEditParams = { id: string, queued_id: string, text: string, attachments?: Array<Attachment>, };

export type SessionsRevertParams = { id: string, paths: Array<string>, };

export type SessionsRenameParams = { id: string, title: string, };

export type SessionsUndoParams = { id: string, turn: number, scope: UndoScope, };

export type SessionsUndoPreviewParams = { id: string, turn: number, };

export type UndoPreview = { restored: Array<string>, kept: Array<string>, };

export type UndoScope = "messages" | "everything";

export type SessionsStepParams = { id: string, subagent?: string, entry: number, };

export type SessionsBackgroundStopParams = { id: string, task: string, };

export type SessionsChangesParams = { id: string, turn: number, };

export type Deleted = { kept_worktree?: string | null, };

export type SessionsHistoryParams = { id: string, before: number, };

export type History = { entries: Array<Entry>, turns: Array<Turn>, has_earlier?: boolean, };

export type UploadsAddParams = { name: string, media_type: string, data: string, };

export type UploadsReadParams = { id: string, };

export type FileChange = { path: string, added: number, removed: number, };

export type FileDiff = { diff: string, path: string, added: number, removed: number, };

export type Turn = { id: number, started_at_ms: number, end?: TurnEnd | null, changes?: Array<FileChange>, woken_by?: EndedTask | null, };

export type TurnEnd = { at_ms: number, outcome: Outcome, };

export type EndedTask = { title: string, status: StepStatus, };

export type Outcome = { "kind": "done" } | { "kind": "stopped" } | { "kind": "failed", message: string, };

export type Entry = { id: number, turn: number, } & ({ "kind": "message", is_read: boolean, text: string, attachments?: Array<Attachment>, } | { "kind": "text", text: string, } | { "kind": "images", images: Array<ShownImage>, } | { "kind": "step", action: Action, target: string, status: StepStatus, added?: number, removed?: number, subagent?: Subagent | null, is_background?: boolean, } | { "kind": "question", questions: Array<Question>, answers?: Array<string>, is_open: boolean, });

export type EntryBody = { "kind": "message", is_read: boolean, text: string, attachments?: Array<Attachment>, } | { "kind": "text", text: string, } | { "kind": "images", images: Array<ShownImage>, } | { "kind": "step", action: Action, target: string, status: StepStatus, added?: number, removed?: number, subagent?: Subagent | null, is_background?: boolean, } | { "kind": "question", questions: Array<Question>, answers?: Array<string>, is_open: boolean, };

export type ShownImage = { id: string, media_type: string, caption: string, width: number, height: number, };

export type Step = { action: Action, target: string, status: StepStatus, added?: number, removed?: number, subagent?: Subagent | null, is_background?: boolean, };

export type Subagent = { id: string, role?: string | null, started_at_ms: number, ended_at_ms?: number | null, doing?: Activity | null, };

export type Activity = { action: Action, target: string, };

export type Action = "run" | "read" | "edit" | "search" | "browse" | "use";

export type StepStatus = "running" | "done" | "failed" | "stopped";

export type Question = { text: string, options: Array<QuestionOption>, is_multiple: boolean, };

export type QuestionOption = { label: string, description?: string, };

export type TranscriptEvent = { "kind": "snapshot", entries: Array<Entry>, turns: Array<Turn>, has_earlier?: boolean, } | { "kind": "entry", entry: Entry, } | { "kind": "append", id: number, text: string, } | { "kind": "remove", id: number, } | { "kind": "turn", turn: Turn, };

export interface MethodMap {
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
