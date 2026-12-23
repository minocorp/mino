import { readFile, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";

import { Connection, type FrameTransport, type KnownHost } from "@mino/client";
import type {
  AgentCatalog,
  MachineSettings,
  MethodMap,
  MethodName,
  Project,
  Session,
  Status,
  TerminalEvent,
  TranscriptEvent,
} from "@mino/proto";

import {
  type DaemonPaths,
  NodeSocketTransport,
  NodeWsTransport,
  resolveDaemonPaths,
  spawnLocalDaemon,
} from "./daemon-transport";

export const LOCAL_HOST_ID = "local";
const DAEMON_WAIT_ATTEMPTS = 25;
const DAEMON_WAIT_MS = 120;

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
  connecting: Promise<void>;
  disposed: boolean;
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
  private readonly clientPeer = { name: "mino-desktop", version: "0.1.0" };

  constructor(userDataDir: string) {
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
      void this.connectHost(host, host.meta.isLocal);
    }
  }

  snapshot(): KnownHost[] {
    return [...this.hosts.values()].map((h) => ({ ...h.meta }));
  }

  machineStatus(hostId: string): { status: Status | null; settings: MachineSettings | null; logFile: string } {
    const host = this.hosts.get(hostId);
    return {
      status: host?.status ?? null,
      settings: host?.settings ?? null,
      logFile: this.paths.logFile,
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
      if (entry) void this.connectHost(entry, false);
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
    await this.connectHost(local, true);
    if (!local.connection) throw new Error("The daemon did not start");
  }

  async restartLocalDaemon(): Promise<void> {
    await this.call(LOCAL_HOST_ID, "daemon/stop", null).catch(() => {});
    const local = this.hosts.get(LOCAL_HOST_ID);
    for (let attempt = 0; attempt < DAEMON_WAIT_ATTEMPTS && local?.connection; attempt++) {
      await sleep(DAEMON_WAIT_MS);
    }
    await this.startLocalDaemon();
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

  async subscribeSession(
    hostId: string,
    sessionId: string,
    onEvent: (event: TranscriptEvent) => void,
  ): Promise<() => Promise<void>> {
    const entry = this.hosts.get(hostId);
    if (!entry?.connection) {
      throw new Error(`host ${hostId} is offline`);
    }
    const sub = await entry.connection.subscribe<TranscriptEvent>({ session: sessionId }, onEvent);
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
      connecting: Promise.resolve(),
      disposed: false,
    });
    this.scheduleEmit();
  }

  private connectHost(entry: LiveHost, allowSpawn: boolean): Promise<void> {
    entry.connecting = entry.connecting.then(async () => {
      if (!entry.disposed && !entry.connection) await this.openConnection(entry, allowSpawn);
    });
    return entry.connecting;
  }

  private async openConnection(entry: LiveHost, allowSpawn: boolean): Promise<void> {
    let transport: FrameTransport | null = null;
    try {
      transport = entry.meta.isLocal
        ? await this.connectLocalWithSpawn(allowSpawn)
        : await NodeWsTransport.connect(entry.meta.address ?? "");

      if (entry.disposed) {
        transport.close();
        return;
      }

      const connection = new Connection(transport);
      await connection.initialize(this.clientPeer);
      entry.connection = connection;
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
        }),
        connection.subscribe<MachineSettings>("settings", (settings) => {
          entry.settings = settings;
          this.scheduleEmit();
        }),
      ]);

      entry.status = daemonSub.initial;
      entry.meta.projects = projectsSub.initial;
      entry.meta.sessions = sessionsSub.initial;
      entry.settings = settingsSub.initial;
      this.scheduleEmit();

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

  private async connectLocalWithSpawn(allowSpawn: boolean): Promise<NodeSocketTransport> {
    try {
      return await NodeSocketTransport.connect(this.paths.socketPath);
    } catch (err) {
      if (!allowSpawn) throw err;
      spawnLocalDaemon(this.paths);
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
    if (entry.disposed || entry.reconnectTimer) return;
    entry.reconnectTimer = setTimeout(() => {
      entry.reconnectTimer = null;
      void this.connectHost(entry, false);
    }, 2500);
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

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
