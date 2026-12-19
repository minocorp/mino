import { Connection } from "./connection";
import { ClientError } from "./jsonrpc";
import type { OpenLink } from "./link";
import {
  REVISION,
  type AgentCatalog,
  type Attachment,
  type Deleted,
  type Draft,
  type FileDiff,
  type FileMatch,
  type FilesRoot,
  type Folder,
  type History,
  type Host,
  type MachineSettings,
  type MethodName,
  type Output,
  type Params,
  type Peer,
  type Project,
  type Session,
  type SessionsSendParams,
  type SessionsStartParams,
  type SettingsChange,
  type Status,
  type TailscaleStatus,
  type Terminal,
  type TerminalSize,
  type Topic,
  type UndoScope,
  type UploadsAddParams,
} from "./protocol";

export type LinkState = "connecting" | "connected" | "offline";

const PING_INTERVAL_MS = 15_000;
const REPLY_TIMEOUT_MS = 10_000;
const RETRY_MIN_MS = 500;
const RETRY_MAX_MS = 10_000;

type Subscription = {
  topic: Topic;
  listener: (value: unknown) => void;
  remote: number | null;
};

export class HostLink {
  readonly #open: OpenLink;
  readonly #client: Peer;
  readonly #subscriptions = new Set<Subscription>();
  readonly #stateListeners = new Set<(state: LinkState) => void>();
  #endpoint: string;
  #state: LinkState = "connecting";
  #connection: Connection | null = null;
  #retries = 0;
  #retryTimer: ReturnType<typeof setTimeout> | undefined;
  #pingTimer: ReturnType<typeof setInterval> | undefined;
  #disposed = false;

  constructor(endpoint: string, open: OpenLink, client: Peer) {
    this.#endpoint = endpoint;
    this.#open = open;
    this.#client = client;
    void this.#connect();
  }

  get endpoint(): string {
    return this.#endpoint;
  }

  get state(): LinkState {
    return this.#state;
  }

  moveTo(endpoint: string): void {
    this.#endpoint = endpoint;
    this.#connection?.close();
  }

  onState(listener: (state: LinkState) => void): () => void {
    this.#stateListeners.add(listener);
    listener(this.#state);
    return () => {
      this.#stateListeners.delete(listener);
    };
  }

  subscribe<T>(topic: Topic, listener: (value: T) => void): () => void {
    const subscription: Subscription = {
      topic,
      listener: (value) => listener(value as T),
      remote: null,
    };
    this.#subscriptions.add(subscription);
    if (this.#connection) {
      void this.#attach(this.#connection, subscription).catch(() => undefined);
    }
    return () => {
      this.#subscriptions.delete(subscription);
      const { remote } = subscription;
      subscription.remote = null;
      if (remote !== null) {
        void this.#connection?.unsubscribe(remote).catch(() => undefined);
      }
    };
  }

  request<M extends MethodName>(method: M, ...params: Params<M>): Promise<Output<M>> {
    if (!this.#connection) {
      return Promise.reject(new ClientError(`${this.endpoint} is ${this.#state}`));
    }
    return this.#connection.request(method, ...params);
  }

  status(): Promise<Status> {
    return this.request("daemon/status");
  }

  stop(): Promise<null> {
    return this.request("daemon/stop");
  }

  hosts(): Promise<Host[]> {
    return this.request("hosts/list");
  }

  enableTailscale(owners?: string[]): Promise<TailscaleStatus> {
    return this.request("tailscale/enable", { owners });
  }

  disableTailscale(): Promise<TailscaleStatus> {
    return this.request("tailscale/disable");
  }

  updateSettings(change: SettingsChange): Promise<MachineSettings> {
    return this.request("settings/update", change);
  }

  agents(project?: string): Promise<AgentCatalog[]> {
    return this.request("agents/list", { project });
  }

  addProject(path: string): Promise<Project> {
    return this.request("projects/add", { path });
  }

  branches(project: string): Promise<string[]> {
    return this.request("projects/branches", { id: project });
  }

  folder(path?: string): Promise<Folder> {
    return this.request("folders/list", { path });
  }

  createFolder(parent: string, name: string): Promise<Folder> {
    return this.request("folders/create", { parent, name });
  }

  searchFiles(root: FilesRoot, query: string): Promise<FileMatch[]> {
    return this.request("files/search", { root, query });
  }

  startSession(params: SessionsStartParams): Promise<Session> {
    return this.request("sessions/start", params);
  }

  send(params: SessionsSendParams): Promise<null> {
    return this.request("sessions/send", params);
  }

  answer(id: string, entry: number, answers: string[]): Promise<null> {
    return this.request("sessions/answer", { id, entry, answers });
  }

  stopSession(id: string): Promise<Draft> {
    return this.request("sessions/stop", { id });
  }

  undo(id: string, turn: number, scope: UndoScope): Promise<Draft> {
    return this.request("sessions/undo", { id, turn, scope });
  }

  markRead(id: string): Promise<null> {
    return this.request("sessions/read", { id });
  }

  renameSession(id: string, title: string): Promise<null> {
    return this.request("sessions/rename", { id, title });
  }

  deleteSession(id: string): Promise<Deleted> {
    return this.request("sessions/delete", { id });
  }

  stepDetail(id: string, entry: number): Promise<string> {
    return this.request("sessions/step", { id, entry });
  }

  changes(id: string, turn: number): Promise<FileDiff[]> {
    return this.request("sessions/changes", { id, turn });
  }

  uncommitted(id: string): Promise<FileDiff[]> {
    return this.request("sessions/uncommitted", { id });
  }

  terminals(session: string): Promise<Terminal[]> {
    return this.request("terminals/list", { session });
  }

  openTerminal(session: string, size: TerminalSize): Promise<Terminal> {
    return this.request("terminals/open", { session, size });
  }

  writeTerminal(id: string, data: string): Promise<null> {
    return this.request("terminals/write", { id, data });
  }

  resizeTerminal(id: string, size: TerminalSize): Promise<null> {
    return this.request("terminals/resize", { id, size });
  }

  closeTerminal(id: string): Promise<null> {
    return this.request("terminals/close", { id });
  }

  history(id: string, before: number): Promise<History> {
    return this.request("sessions/history", { id, before });
  }

  upload(upload: UploadsAddParams): Promise<Attachment> {
    return this.request("uploads/add", upload);
  }

  readUpload(id: string): Promise<string> {
    return this.request("uploads/read", { id });
  }

  dispose(): void {
    this.#disposed = true;
    clearTimeout(this.#retryTimer);
    clearInterval(this.#pingTimer);
    const connection = this.#connection;
    this.#connection = null;
    connection?.close();
    this.#stateListeners.clear();
  }

  async #connect(): Promise<void> {
    this.#setState("connecting");
    const connection = await this.#establish().catch(() => null);
    if (!connection) {
      this.#retry();
      return;
    }
    if (this.#disposed) {
      connection.close();
      return;
    }
    this.#connection = connection;
    this.#pingTimer = setInterval(() => void this.#keepAlive(connection), PING_INTERVAL_MS);
    await Promise.allSettled(
      [...this.#subscriptions].map((subscription) => this.#attach(connection, subscription)),
    );
    if (this.#connection === connection) {
      this.#retries = 0;
      this.#setState("connected");
    }
  }

  async #establish(): Promise<Connection> {
    const connection = await Connection.open(this.#open, this.endpoint, (closed) => this.#lost(closed));
    try {
      const greeting = connection.request("initialize", { client: this.#client, revision: REVISION });
      await withTimeout(greeting, REPLY_TIMEOUT_MS);
      return connection;
    } catch (error) {
      connection.close();
      throw error;
    }
  }

  async #attach(connection: Connection, subscription: Subscription): Promise<void> {
    const remote = await connection.subscribe(subscription.topic, (value) => {
      if (this.#subscriptions.has(subscription)) {
        subscription.listener(value);
      }
    });
    if (this.#subscriptions.has(subscription)) {
      subscription.remote = remote;
    } else {
      await connection.unsubscribe(remote);
    }
  }

  async #keepAlive(connection: Connection): Promise<void> {
    try {
      await withTimeout(connection.request("ping"), REPLY_TIMEOUT_MS);
    } catch {
      connection.close();
    }
  }

  #lost(connection: Connection): void {
    if (this.#connection !== connection) {
      return;
    }
    this.#connection = null;
    clearInterval(this.#pingTimer);
    for (const subscription of this.#subscriptions) {
      subscription.remote = null;
    }
    this.#retry();
  }

  #retry(): void {
    if (this.#disposed) {
      return;
    }
    this.#setState("offline");
    const delay = Math.min(RETRY_MIN_MS * 2 ** this.#retries, RETRY_MAX_MS);
    this.#retries += 1;
    this.#retryTimer = setTimeout(() => void this.#connect(), delay);
  }

  #setState(state: LinkState): void {
    if (this.#state === state) {
      return;
    }
    this.#state = state;
    for (const listener of this.#stateListeners) {
      listener(state);
    }
  }
}

function withTimeout<T>(promise: Promise<T>, timeoutMs: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new ClientError("timed out")), timeoutMs);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error: unknown) => {
        clearTimeout(timer);
        reject(error);
      },
    );
  });
}
