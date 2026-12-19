export const REVISION = 1;

export type Action = "run" | "read" | "edit" | "search" | "browse" | "use";

export type Agent = "claude" | "codex";

export type AgentCatalog = { agent: Agent, name: string, models: Array<Model>, commands: Array<SlashCommand>, error?: string | null, };

export type AgentsListParams = { project?: string | null, };

export type Attachment = { id: string, name: string, media_type: string, };

export type Checkout = { "kind": "current" } | { "kind": "branch", name: string, } | { "kind": "worktree" };

export type Deleted = { kept_worktree?: string | null, };

export type Draft = { text: string, attachments?: Array<Attachment>, };

export type Endpoint = { "kind": "tailnet", address: string, } | { "kind": "unknown" };

export type Entry = { id: number, turn: number, } & ({ "kind": "message", is_read: boolean, text: string, attachments?: Array<Attachment>, } | { "kind": "text", text: string, } | { "kind": "step", action: Action, target: string, status: StepStatus, added?: number, removed?: number, } | { "kind": "question", questions: Array<Question>, answers?: Array<string>, is_open: boolean, });

export type Event = { subscription: number, value: unknown, };

export type FileChange = { path: string, added: number, removed: number, };

export type FileDiff = { diff: string, path: string, added: number, removed: number, };

export type FileMatch = { path: string, is_folder: boolean, };

export type FilesRoot = { "kind": "project", id: string, } | { "kind": "session", id: string, };

export type FilesSearchParams = { root: FilesRoot, query: string, };

export type Folder = { path: string, label: string, parent?: string | null, is_home: boolean, folders: Array<Subfolder>, };

export type FoldersCreateParams = { parent: string, name: string, };

export type FoldersListParams = { path?: string | null, };

export type History = { entries: Array<Entry>, turns: Array<Turn>, has_earlier?: boolean, };

export type Host = { node: string, name: string, os: string, self: boolean, endpoints: Array<Endpoint>, };

export type InitializeParams = { client: Peer, revision: number, };

export type InitializeResult = { revision: number, daemon: Peer, };

export type MachineSettings = { keep_awake: boolean, start_at_login: boolean, };

export type Model = { id: string, name: string, efforts: Array<string>, default_effort?: string | null, is_default: boolean, };

export type ModelChoice = { agent: Agent, model: string, effort?: string | null, };

export type Outcome = { "kind": "done" } | { "kind": "stopped" } | { "kind": "failed", message: string, };

export type Peer = { name: string, version: string, };

export type Project = { id: string, name: string, path: string, branch?: string | null, };

export type ProjectParams = { id: string, };

export type ProjectsAddParams = { path: string, };

export type Question = { text: string, options: Array<QuestionOption>, is_multiple: boolean, };

export type QuestionOption = { label: string, description?: string, };

export type Session = { id: string, title: string, project?: string | null, worktree_branch?: string | null, status: SessionStatus, is_unread: boolean, updated_at_ms: number, working_since_ms?: number | null, agent: Agent, model: string, effort?: string | null, };

export type SessionParams = { id: string, };

export type SessionStatus = "idle" | "working" | "question" | "failed";

export type SessionsAnswerParams = { id: string, entry: number, answers: Array<string>, };

export type SessionsChangesParams = { id: string, turn: number, };

export type SessionsHistoryParams = { id: string, before: number, };

export type SessionsRenameParams = { id: string, title: string, };

export type SessionsSendParams = { id: string, model: string, effort?: string | null, text: string, attachments?: Array<Attachment>, };

export type SessionsStartParams = { project?: string | null, checkout: Checkout, agent: Agent, model: string, effort?: string | null, text: string, attachments?: Array<Attachment>, };

export type SessionsStepParams = { id: string, entry: number, };

export type SessionsUndoParams = { id: string, turn: number, scope: UndoScope, };

export type SettingsChange = { keep_awake?: boolean | null, start_at_login?: boolean | null, };

export type SlashCommand = { name: string, description: string, };

export type Status = { version: string, pid: number, started_at_secs: number, clients: number, tailscale: TailscaleStatus, is_isolated: boolean, };

export type StepStatus = "running" | "done" | "failed" | "stopped";

export type Subfolder = { name: string, path: string, is_git: boolean, };

export type SubscribeParams = { topic: Topic, };

export type SubscribeResult = { subscription: number, value: unknown, };

export type TailscaleEnableParams = { owners?: Array<string> | null, };

export type TailscaleState = "off" | "serving" | "unavailable" | "unknown";

export type TailscaleStatus = { state: TailscaleState, owners: Array<string>, addresses?: Array<string>, error?: string | null, };

export type Terminal = { id: string, session: string, number: number, };

export type TerminalEvent = { "kind": "snapshot", data: string, } | { "kind": "output", data: string, } | { "kind": "exited" };

export type TerminalParams = { id: string, };

export type TerminalSize = { cols: number, rows: number, };

export type TerminalsListParams = { session: string, };

export type TerminalsOpenParams = { session: string, size: TerminalSize, };

export type TerminalsResizeParams = { id: string, size: TerminalSize, };

export type TerminalsWriteParams = { id: string, data: string, };

export type Topic = "daemon" | "projects" | "sessions" | "settings" | { "session": string } | { "terminal": string };

export type TranscriptEvent = { "kind": "snapshot", entries: Array<Entry>, turns: Array<Turn>, has_earlier?: boolean, } | { "kind": "entry", entry: Entry, } | { "kind": "append", id: number, text: string, } | { "kind": "remove", id: number, } | { "kind": "turn", turn: Turn, };

export type Turn = { id: number, started_at_ms: number, end?: TurnEnd | null, changes?: Array<FileChange>, };

export type TurnEnd = { at_ms: number, outcome: Outcome, };

export type UndoScope = "messages" | "everything";

export type UnsubscribeParams = { subscription: number, };

export type UploadsAddParams = { name: string, media_type: string, data: string, };

export type UploadsReadParams = { id: string, };

export type Methods = {
  "agents/list": { params: AgentsListParams, output: Array<AgentCatalog>, },
  "daemon/status": { params: null, output: Status, },
  "daemon/stop": { params: null, output: null, },
  "files/search": { params: FilesSearchParams, output: Array<FileMatch>, },
  "folders/create": { params: FoldersCreateParams, output: Folder, },
  "folders/list": { params: FoldersListParams, output: Folder, },
  "hosts/list": { params: null, output: Array<Host>, },
  "initialize": { params: InitializeParams, output: InitializeResult, },
  "ping": { params: null, output: string, },
  "projects/add": { params: ProjectsAddParams, output: Project, },
  "projects/branches": { params: ProjectParams, output: Array<string>, },
  "sessions/answer": { params: SessionsAnswerParams, output: null, },
  "sessions/changes": { params: SessionsChangesParams, output: Array<FileDiff>, },
  "sessions/delete": { params: SessionParams, output: Deleted, },
  "sessions/history": { params: SessionsHistoryParams, output: History, },
  "sessions/read": { params: SessionParams, output: null, },
  "sessions/rename": { params: SessionsRenameParams, output: null, },
  "sessions/send": { params: SessionsSendParams, output: null, },
  "sessions/start": { params: SessionsStartParams, output: Session, },
  "sessions/step": { params: SessionsStepParams, output: string, },
  "sessions/stop": { params: SessionParams, output: Draft, },
  "sessions/uncommitted": { params: SessionParams, output: Array<FileDiff>, },
  "sessions/undo": { params: SessionsUndoParams, output: Draft, },
  "settings/update": { params: SettingsChange, output: MachineSettings, },
  "subscribe": { params: SubscribeParams, output: SubscribeResult, },
  "tailscale/disable": { params: null, output: TailscaleStatus, },
  "tailscale/enable": { params: TailscaleEnableParams, output: TailscaleStatus, },
  "terminals/close": { params: TerminalParams, output: null, },
  "terminals/list": { params: TerminalsListParams, output: Array<Terminal>, },
  "terminals/open": { params: TerminalsOpenParams, output: Terminal, },
  "terminals/resize": { params: TerminalsResizeParams, output: null, },
  "terminals/write": { params: TerminalsWriteParams, output: null, },
  "unsubscribe": { params: UnsubscribeParams, output: null, },
  "uploads/add": { params: UploadsAddParams, output: Attachment, },
  "uploads/read": { params: UploadsReadParams, output: string, },
};
