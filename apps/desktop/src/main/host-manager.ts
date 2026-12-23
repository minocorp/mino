import { readFile, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";

import { Connection, type FrameTransport, type KnownHost } from "@mino/client";
import type {
  AgentCatalog,
  MachineSettings,
  MethodMap,
  MethodName,
  Peer,
  Project,
  Session,
  Status,
  TerminalEvent,
  Topic,
  TranscriptEvent,
} from "@mino/proto";

import { installDaemonProgram } from "./daemon-program";
import {
  type DaemonPaths,
  findDaemonExecutable,
  NodeSocketTransport,
  NodeWsTransport,
  resolveDaemonPaths,
  spawnLocalDaemon,
} from "./daemon-transport";
import { isDaemonIdle, isOlderDaemon } from "./daemon-update";

export const LOCAL_HOST_ID = "local";
const DAEMON_WAIT_ATTEMPTS = 25;
const DAEMON_WAIT_MS = 120;
const DAEMON_STOP_ATTEMPTS = 80;
const HANDSHAKE_TIMEOUT_MS = 10_000;
const REPLACE_CHECK_MS = 60_000;
const RETRY_MIN_MS = 500;
const RETRY_MAX_MS = 10_000;

interface SavedHost {
  id: string;
  name: string;
  address: string;
}

interface LiveHost {
  meta: KnownHost;
  status: Status | null;
  settings: MachineSettings | null;
  connection: Connection | null;
  reconnectTimer: NodeJS.Timeout | null;
  failures: number;
  connecting: Promise<void>;
  disposed: boolean;
}

export interface AppBuild {
  version: string;
  isPackaged: boolean;
}

export interface MachineStatus {
  status: Status | null;
  settings: MachineSettings | null;
  logFile: string;
  isUpdateWaiting: boolean;
}

export interface HostNotificationEvent {
  host: string;
  session: Session;
  reason: "question" | "failed" | "finished";
}

export class HostManager {
  readonly paths: DaemonPaths;
  private readonly hostsFile: string;
  private readonly hosts = new Map<string, LiveHost>();
  private readonly listeners = new Set<(hosts: KnownHost[]) => void>();
  private readonly notifyListeners = new Set<(event: HostNotificationEvent) => void>();
  private emitTimer: NodeJS.Timeout | null = null;
  private readonly clientPeer: Peer;
  private daemonProgram: Promise<string> | null = null;
  private replaceTimer: NodeJS.Timeout | null = null;
  private isRestarting = false;
  private isCheckingDaemon = false;
  private hasReplacedDaemon = false;
  private hasSpawnedDaemon = false;

  constructor(
    userDataDir: string,
    private readonly build: AppBuild,
  ) {
    this.clientPeer = { name: "mino-desktop", version: build.version };
    this.paths = resolveDaemonPaths();
    this.hostsFile = path.join(userDataDir, "hosts.json");
  }

  async start(): Promise<void> {
    this.registerHost({
      id: LOCAL_HOST_ID,
      name: os.hostname().replace(/\.local$/, ""),
      os: process.platform,
      isLocal: true,
      state: "connecting",
      seenAtMs: Date.now(),
      projects: [],
      sessions: [],
      agents: [],
    });

    const saved = await this.loadSavedHosts();
    for (const remote of saved) {
      this.registerHost({
        id: remote.id,
        name: remote.name,
        os: null,
        isLocal: false,
        address: remote.address,
        state: "connecting",
        seenAtMs: 0,
        projects: [],
        sessions: [],
        agents: [],
      });
    }

    for (const host of this.hosts.values()) {
      void this.connectHost(host);
    }
    this.replaceTimer = setInterval(() => void this.replaceOlderDaemon(), REPLACE_CHECK_MS);
  }

  checkConnections(): void {
    for (const host of this.hosts.values()) {
      if (host.connection) {
        void host.connection.check();
        continue;
      }
      host.failures = 0;
      if (host.reconnectTimer) clearTimeout(host.reconnectTimer);
      host.reconnectTimer = null;
      void this.connectHost(host);
    }
  }

  snapshot(): KnownHost[] {
    return [...this.hosts.values()].map((h) => ({ ...h.meta }));
  }

  machineStatus(hostId: string): MachineStatus {
    const host = this.hosts.get(hostId);
    return {
      status: host?.status ?? null,
      settings: host?.settings ?? null,
      logFile: this.paths.logFile,
      isUpdateWaiting: Boolean(host?.meta.isLocal && this.hasOlderDaemon(host)),
    };
  }

  onHosts(listener: (hosts: KnownHost[]) => void): () => void {
    this.listeners.add(listener);
    listener(this.snapshot());
    return () => this.listeners.delete(listener);
  }

  onNotification(listener: (event: HostNotificationEvent) => void): () => void {
    this.notifyListeners.add(listener);
    return () => this.notifyListeners.delete(listener);
  }

  async addRemoteHost(address: string, name?: string): Promise<string> {
    const trimmed = address.trim();
    const id = `remote-${trimmed}`;
    if (!this.hosts.has(id)) {
      this.registerHost({
        id,
        name: name || trimmed,
        os: null,
        isLocal: false,
        address: trimmed,
        state: "connecting",
        seenAtMs: 0,
        projects: [],
        sessions: [],
        agents: [],
      });
      await this.persistSavedHosts();
      const entry = this.hosts.get(id);
      if (entry) void this.connectHost(entry);
    }
    return id;
  }

  async removeRemoteHost(hostId: string): Promise<void> {
    if (hostId === LOCAL_HOST_ID) return;
    const entry = this.hosts.get(hostId);
    if (!entry) return;
    entry.disposed = true;
    if (entry.reconnectTimer) clearTimeout(entry.reconnectTimer);
    entry.connection?.close();
    this.hosts.delete(hostId);
    await this.persistSavedHosts();
    this.scheduleEmit();
  }

  async startLocalDaemon(): Promise<void> {
    const local = this.hosts.get(LOCAL_HOST_ID);
    if (!local) return;
    await this.connectHost(local);
    if (!local.connection) throw new Error("The daemon did not start");
  }

  async restartIdleDaemon(): Promise<void> {
    const local = this.hosts.get(LOCAL_HOST_ID);
    if (local?.connection && !(await isDaemonIdle(local.connection, () => local.meta.sessions))) {
      throw new Error("Close your terminals and stop your agents, then check again.");
    }
    await this.restartLocalDaemon();
  }

  async restartLocalDaemon(): Promise<void> {
    if (this.isRestarting) return;
    this.isRestarting = true;
    try {
      const local = this.hosts.get(LOCAL_HOST_ID);
      const pid = local?.status?.pid;
      await this.call(LOCAL_HOST_ID, "daemon/stop", null).catch(() => {});
      for (let attempt = 0; attempt < DAEMON_STOP_ATTEMPTS && (local?.connection || isRunning(pid)); attempt++) {
        await sleep(DAEMON_WAIT_MS);
      }
      await this.startLocalDaemon();
    } finally {
      this.isRestarting = false;
      const local = this.hosts.get(LOCAL_HOST_ID);
      if (local && !local.connection) this.scheduleReconnect(local);
    }
  }

  async call<M extends MethodName>(
    hostId: string,
    method: M,
    params: MethodMap[M]["params"],
  ): Promise<MethodMap[M]["output"]> {
    const entry = this.hosts.get(hostId);
    if (!entry?.connection) {
      throw new Error(`host ${hostId} is offline`);
    }
    return entry.connection.call(method, params);
  }

  subscribeSession(
    hostId: string,
    sessionId: string,
    onEvent: (event: TranscriptEvent) => void,
  ): Promise<() => Promise<void>> {
    return this.subscribeTranscript(hostId, { session: sessionId }, onEvent);
  }

  subscribeSubagent(
    hostId: string,
    target: { session: string; id: string },
    onEvent: (event: TranscriptEvent) => void,
  ): Promise<() => Promise<void>> {
    return this.subscribeTranscript(hostId, { subagent: target }, onEvent);
  }

  private async subscribeTranscript(
    hostId: string,
    topic: Topic,
    onEvent: (event: TranscriptEvent) => void,
  ): Promise<() => Promise<void>> {
    const entry = this.hosts.get(hostId);
    if (!entry?.connection) {
      throw new Error(`host ${hostId} is offline`);
    }
    const sub = await entry.connection.subscribe<TranscriptEvent>(topic, onEvent);
    onEvent(sub.initial);
    return sub.unsubscribe;
  }

  async subscribeTerminal(
    hostId: string,
    terminalId: string,
    onEvent: (event: TerminalEvent) => void,
  ): Promise<() => Promise<void>> {
    const entry = this.hosts.get(hostId);
    if (!entry?.connection) {
      throw new Error(`host ${hostId} is offline`);
    }
    const sub = await entry.connection.subscribe<TerminalEvent>({ terminal: terminalId }, onEvent);
    onEvent(sub.initial);
    return sub.unsubscribe;
  }

  dispose(): void {
    if (this.emitTimer) clearTimeout(this.emitTimer);
    if (this.replaceTimer) clearInterval(this.replaceTimer);
    for (const host of this.hosts.values()) {
      host.disposed = true;
      if (host.reconnectTimer) clearTimeout(host.reconnectTimer);
      host.connection?.close();
    }
    this.hosts.clear();
  }

  private registerHost(meta: KnownHost): void {
    this.hosts.set(meta.id, {
      meta,
      status: null,
      settings: null,
      connection: null,
      reconnectTimer: null,
      failures: 0,
      connecting: Promise.resolve(),
      disposed: false,
    });
    this.scheduleEmit();
  }

  private hasOlderDaemon({ status }: LiveHost): boolean {
    return this.build.isPackaged && status !== null && isOlderDaemon(status.version, this.build.version);
  }

  private async replaceOlderDaemon(): Promise<void> {
    const local = this.hosts.get(LOCAL_HOST_ID);
    if (!local?.connection || this.isCheckingDaemon || this.isRestarting || this.hasReplacedDaemon) return;
    if (!this.hasOlderDaemon(local)) return;
    this.isCheckingDaemon = true;
    try {
      if (await isDaemonIdle(local.connection, () => local.meta.sessions)) {
        this.hasReplacedDaemon = true;
        await this.restartLocalDaemon();
      }
    } catch (error) {
      console.error("Could not replace the daemon", error);
    } finally {
      this.isCheckingDaemon = false;
    }
  }

  private programPath(): Promise<string> {
    const bundled = findDaemonExecutable();
    if (!this.build.isPackaged || process.env.MINO_DAEMON_BIN) return Promise.resolve(bundled);
    this.daemonProgram ??= installDaemonProgram(bundled, path.join(this.paths.data, "bin")).catch((error) => {
      console.error("Could not install the daemon", error);
      this.daemonProgram = null;
      return bundled;
    });
    return this.daemonProgram;
  }

  private keepStartingAtLogin(entry: LiveHost, connection: Connection): void {
    if (!entry.meta.isLocal || !this.hasSpawnedDaemon || !this.build.isPackaged) return;
    this.hasSpawnedDaemon = false;
    if (!entry.settings?.start_at_login) return;
    void connection.call("settings/update", { start_at_login: true }).catch(() => {});
  }

  private connectHost(entry: LiveHost): Promise<void> {
    entry.connecting = entry.connecting.then(async () => {
      if (!entry.disposed && !entry.connection) await this.openConnection(entry);
    });
    return entry.connecting;
  }

  private async openConnection(entry: LiveHost): Promise<void> {
    let transport: FrameTransport | null = null;
    try {
      transport = entry.meta.isLocal
        ? await this.connectLocal()
        : await NodeWsTransport.connect(entry.meta.address ?? "");

      if (entry.disposed) {
        transport.close();
        return;
      }

      const connection = new Connection(transport);
      const handshake = setTimeout(() => connection.close(), HANDSHAKE_TIMEOUT_MS);
      await connection.initialize(this.clientPeer).finally(() => clearTimeout(handshake));
      connection.keepAlive();
      entry.connection = connection;
      entry.failures = 0;
      entry.meta.state = "connected";
      entry.meta.seenAtMs = Date.now();

      connection.onClose(() => {
        if (entry.connection === connection) {
          entry.connection = null;
          entry.meta.state = "offline";
          this.scheduleEmit();
          this.scheduleReconnect(entry);
        }
      });

      const [daemonSub, projectsSub, sessionsSub, settingsSub] = await Promise.all([
        connection.subscribe<Status>("daemon", (status) => {
          entry.status = status;
          entry.meta.seenAtMs = Date.now();
          this.scheduleEmit();
        }),
        connection.subscribe<Project[]>("projects", (projects) => {
          entry.meta.projects = projects;
          this.scheduleEmit();
        }),
        connection.subscribe<Session[]>("sessions", (sessions) => {
          this.detectNotifications(entry.meta.id, entry.meta.sessions, sessions);
          entry.meta.sessions = sessions;
          this.scheduleEmit();
          if (entry.meta.isLocal) void this.replaceOlderDaemon();
        }),
        connection.subscribe<MachineSettings>("settings", (settings) => {
          entry.settings = settings;
          this.scheduleEmit();
        }),
      ]);

      entry.status = daemonSub.initial;
      entry.meta.projects = projectsSub.initial;
      this.detectNotifications(entry.meta.id, entry.meta.sessions, sessionsSub.initial);
      entry.meta.sessions = sessionsSub.initial;
      entry.settings = settingsSub.initial;
      this.scheduleEmit();
      this.keepStartingAtLogin(entry, connection);
      if (entry.meta.isLocal) void this.replaceOlderDaemon();

      void connection
        .call("agents/list", { project: null })
        .then((agents) => {
          if (!entry.disposed && entry.connection === connection) {
            entry.meta.agents = agents;
            this.scheduleEmit();
          }
        })
        .catch(() => {});
    } catch {
      entry.connection = null;
      transport?.close();
      entry.meta.state = "offline";
      this.scheduleEmit();
      this.scheduleReconnect(entry);
    }
  }

  private async connectLocal(): Promise<NodeSocketTransport> {
    const program = await this.programPath();
    try {
      return await NodeSocketTransport.connect(this.paths.socketPath);
    } catch (err) {
      spawnLocalDaemon(program, this.paths);
      this.hasSpawnedDaemon = true;
      for (let attempt = 0; attempt < DAEMON_WAIT_ATTEMPTS; attempt++) {
        await sleep(DAEMON_WAIT_MS);
        try {
          return await NodeSocketTransport.connect(this.paths.socketPath);
        } catch {
          // keep waiting for daemon bind
        }
      }
      throw err;
    }
  }

  private scheduleReconnect(entry: LiveHost): void {
    if (entry.disposed || entry.reconnectTimer || (entry.meta.isLocal && this.isRestarting)) return;
    const delay = Math.min(RETRY_MIN_MS * 2 ** entry.failures, RETRY_MAX_MS);
    entry.failures += 1;
    entry.reconnectTimer = setTimeout(() => {
      entry.reconnectTimer = null;
      void this.connectHost(entry);
    }, delay);
  }

  private detectNotifications(hostId: string, previous: Session[], next: Session[]): void {
    const prevById = new Map(previous.map((s) => [s.id, s]));
    for (const session of next) {
      const prev = prevById.get(session.id);
      if (!prev) continue;
      if (prev.status !== "question" && session.status === "question") {
        this.emitNotification({ host: hostId, session, reason: "question" });
      } else if (prev.status !== "failed" && session.status === "failed") {
        this.emitNotification({ host: hostId, session, reason: "failed" });
      } else if (prev.status === "working" && session.status === "idle") {
        this.emitNotification({ host: hostId, session, reason: "finished" });
      }
    }
  }

  private emitNotification(event: HostNotificationEvent): void {
    for (const listener of this.notifyListeners) {
      listener(event);
    }
  }

  private scheduleEmit(): void {
    if (this.emitTimer) return;
    this.emitTimer = setTimeout(() => {
      this.emitTimer = null;
      const snap = this.snapshot();
      for (const listener of this.listeners) {
        listener(snap);
      }
    }, 40);
  }

  private async loadSavedHosts(): Promise<SavedHost[]> {
    try {
      const raw = await readFile(this.hostsFile, "utf8");
      const parsed = JSON.parse(raw) as SavedHost[];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  private async persistSavedHosts(): Promise<void> {
    const remotes: SavedHost[] = [...this.hosts.values()]
      .filter((h) => !h.meta.isLocal && h.meta.address)
      .map((h) => ({ id: h.meta.id, name: h.meta.name, address: h.meta.address ?? "" }));
    await writeFile(this.hostsFile, JSON.stringify(remotes, null, 2), "utf8").catch(() => {});
  }
}

function isRunning(pid: number | undefined): boolean {
  if (!pid) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
