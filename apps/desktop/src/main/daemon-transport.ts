import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import WebSocket from "ws";

import type { FrameTransport } from "@mino/client";
import { TAILNET_PORT } from "@mino/proto";

import { withoutAppImage } from "./daemon-program";

const SOCKET_FILE = "mino.sock";
const SUN_PATH_MAX = 104;

export interface DaemonPaths {
  data: string;
  runtime: string;
  logs: string;
  socketPath: string;
  logFile: string;
  isIsolated: boolean;
}

export function resolveDaemonPaths(): DaemonPaths {
  const override = process.env.MINO_HOME;
  if (override) {
    const runtime = override;
    return {
      data: override,
      runtime,
      logs: path.join(override, "logs"),
      socketPath: localEndpointPath(runtime),
      logFile: path.join(override, "logs", "daemon.log"),
      isIsolated: true,
    };
  }

  const home = os.homedir();
  let data: string;
  let logs: string;
  if (process.platform === "darwin") {
    data = path.join(home, "Library", "Application Support", "mino");
    logs = path.join(home, "Library", "Logs", "mino");
  } else if (process.platform === "win32") {
    const localAppData = process.env.LOCALAPPDATA || path.join(home, "AppData", "Local");
    data = path.join(localAppData, "mino");
    logs = path.join(data, "logs");
  } else {
    data = path.join(xdgFolder("XDG_DATA_HOME") ?? path.join(home, ".local", "share"), "mino");
    logs = path.join(xdgFolder("XDG_STATE_HOME") ?? path.join(home, ".local", "state"), "mino");
  }

  let runtime = data;
  if (process.platform !== "win32") {
    const candidate = path.join(data, SOCKET_FILE);
    if (Buffer.byteLength(candidate) >= SUN_PATH_MAX) {
      const uid = process.getuid ? process.getuid() : 0;
      runtime = path.join(os.tmpdir(), `mino-${uid}`);
    }
  }

  return {
    data,
    runtime,
    logs,
    socketPath: localEndpointPath(runtime),
    logFile: path.join(logs, "daemon.log"),
    isIsolated: false,
  };
}

function xdgFolder(name: string): string | null {
  const folder = process.env[name];
  return folder && path.isAbsolute(folder) ? folder : null;
}

function localEndpointPath(runtime: string): string {
  if (process.platform === "win32") {
    const hash = fnv1a64(Buffer.from(runtime, "utf8")).toString(16).padStart(16, "0");
    return `\\\\.\\pipe\\mino-${hash}`;
  }
  return path.join(runtime, SOCKET_FILE);
}

function fnv1a64(bytes: Buffer): bigint {
  let hash = 0xcbf29ce484222325n;
  const prime = 0x0100000001b3n;
  const mask = 0xffffffffffffffffn;
  for (const byte of bytes) {
    hash = ((hash ^ BigInt(byte)) * prime) & mask;
  }
  return hash;
}

export function findDaemonExecutable(): string {
  const binName = process.platform === "win32" ? "mino-daemon.exe" : "mino-daemon";
  const candidates = [
    process.env.MINO_DAEMON_BIN,
    process.resourcesPath ? path.join(process.resourcesPath, "bin", binName) : undefined,
    path.resolve(process.cwd(), "../../target/release", binName),
    path.resolve(process.cwd(), "../../target/debug", binName),
    path.resolve(process.cwd(), "target/release", binName),
    path.resolve(process.cwd(), "target/debug", binName),
  ].filter((p): p is string => Boolean(p));

  for (const candidate of candidates) {
    if (existsSync(candidate)) {
      return candidate;
    }
  }
  return binName;
}

export function spawnLocalDaemon(program: string, paths: DaemonPaths): void {
  const env = { ...withoutAppImage(process.env) };
  if (paths.isIsolated) {
    env.MINO_HOME = paths.data;
  }
  const child = spawn(program, [], {
    cwd: os.homedir(),
    detached: true,
    stdio: "ignore",
    env,
  });
  child.on("error", (error) => console.error("Could not start the daemon", error));
  child.unref();
}

export class NodeSocketTransport implements FrameTransport {
  private readonly socket: net.Socket;
  private buffer = "";
  private readonly lineListeners = new Set<(line: string) => void>();
  private readonly closeListeners = new Set<(reason?: string) => void>();
  private closed = false;

  private constructor(socket: net.Socket) {
    this.socket = socket;
    socket.setEncoding("utf8");
    socket.on("data", (chunk: string) => {
      this.buffer += chunk;
      let idx = this.buffer.indexOf("\n");
      while (idx >= 0) {
        const line = this.buffer.slice(0, idx);
        this.buffer = this.buffer.slice(idx + 1);
        for (const listener of this.lineListeners) {
          listener(line);
        }
        idx = this.buffer.indexOf("\n");
      }
    });
    socket.on("close", () => this.emitClose("socket closed"));
    socket.on("error", (err) => this.emitClose(err.message));
  }

  static connect(socketPath: string): Promise<NodeSocketTransport> {
    return new Promise((resolve, reject) => {
      const socket = net.createConnection(socketPath);
      const onConnect = () => {
        socket.removeListener("error", onError);
        resolve(new NodeSocketTransport(socket));
      };
      const onError = (err: Error) => {
        socket.removeListener("connect", onConnect);
        reject(err);
      };
      socket.once("connect", onConnect);
      socket.once("error", onError);
    });
  }

  send(line: string): void {
    if (!this.closed) {
      this.socket.write(`${line}\n`);
    }
  }

  onLine(listener: (line: string) => void): () => void {
    this.lineListeners.add(listener);
    return () => this.lineListeners.delete(listener);
  }

  onClose(listener: (reason?: string) => void): () => void {
    this.closeListeners.add(listener);
    return () => this.closeListeners.delete(listener);
  }

  close(): void {
    if (this.closed) return;
    this.closed = true;
    this.socket.destroy();
  }

  private emitClose(reason?: string): void {
    if (this.closed) return;
    this.closed = true;
    for (const listener of this.closeListeners) {
      listener(reason);
    }
  }
}

export class NodeWsTransport implements FrameTransport {
  private readonly ws: WebSocket;
  private readonly lineListeners = new Set<(line: string) => void>();
  private readonly closeListeners = new Set<(reason?: string) => void>();
  private closed = false;

  private constructor(ws: WebSocket) {
    this.ws = ws;
    ws.on("message", (data) => {
      const text = typeof data === "string" ? data : data.toString("utf8");
      for (const listener of this.lineListeners) {
        listener(text);
      }
    });
    ws.on("close", () => this.emitClose("websocket closed"));
    ws.on("error", (err) => this.emitClose(err.message));
  }

  static connect(address: string, port = TAILNET_PORT): Promise<NodeWsTransport> {
    const host = address.includes(":") && !address.startsWith("[") ? `[${address}]` : address;
    const url = `ws://${host}:${port}/`;
    return new Promise((resolve, reject) => {
      const ws = new WebSocket(url, { handshakeTimeout: 5000 });
      const onOpen = () => {
        ws.removeListener("error", onError);
        resolve(new NodeWsTransport(ws));
      };
      const onError = (err: Error) => {
        ws.removeListener("open", onOpen);
        reject(err);
      };
      ws.once("open", onOpen);
      ws.once("error", onError);
    });
  }

  send(line: string): void {
    if (!this.closed && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(line);
    }
  }

  onLine(listener: (line: string) => void): () => void {
    this.lineListeners.add(listener);
    return () => this.lineListeners.delete(listener);
  }

  onClose(listener: (reason?: string) => void): () => void {
    this.closeListeners.add(listener);
    return () => this.closeListeners.delete(listener);
  }

  close(): void {
    if (this.closed) return;
    this.closed = true;
    this.ws.close();
  }

  private emitClose(reason?: string): void {
    if (this.closed) return;
    this.closed = true;
    for (const listener of this.closeListeners) {
      listener(reason);
    }
  }
}
