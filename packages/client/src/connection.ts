import {
  EVENT,
  type Event,
  type InitializeResult,
  type MethodMap,
  type MethodName,
  type Peer,
  REVISION,
  type Request,
  type Response,
  type RpcError,
  type Topic,
} from "@mino/proto";

import type { FrameTransport } from "./transport";

const PING_INTERVAL_MS = 15_000;
const PING_TIMEOUT_MS = 10_000;

export class RpcClientError extends Error {
  readonly code: number;
  readonly data?: unknown;

  constructor(error: RpcError) {
    super(error.message);
    this.name = "RpcClientError";
    this.code = error.code;
    this.data = error.data;
  }
}

interface PendingCall {
  resolve: (value: unknown) => void;
  reject: (error: Error) => void;
}

export class Connection {
  private readonly transport: FrameTransport;
  private nextId = 1;
  private readonly pending = new Map<number, PendingCall>();
  private readonly subscriptions = new Map<number, (value: unknown) => void>();
  private readonly closeListeners = new Set<(reason?: string) => void>();
  private closed = false;
  private heartbeat: ReturnType<typeof setInterval> | undefined;
  private readonly unsubLine: () => void;
  private readonly unsubClose: () => void;

  constructor(transport: FrameTransport) {
    this.transport = transport;
    this.unsubLine = transport.onLine((line) => this.handleLine(line));
    this.unsubClose = transport.onClose((reason) => this.handleClose(reason));
  }

  async initialize(client: Peer): Promise<InitializeResult> {
    return this.call("initialize", { client, revision: REVISION });
  }

  keepAlive(intervalMs = PING_INTERVAL_MS, timeoutMs = PING_TIMEOUT_MS): void {
    clearInterval(this.heartbeat);
    if (!this.closed) this.heartbeat = setInterval(() => void this.check(timeoutMs), intervalMs);
  }

  async check(timeoutMs = PING_TIMEOUT_MS): Promise<void> {
    const expiry = setTimeout(() => this.close(), timeoutMs);
    await this.call("ping", null).catch(() => {});
    clearTimeout(expiry);
  }

  call<M extends MethodName>(
    method: M,
    params: MethodMap[M]["params"],
  ): Promise<MethodMap[M]["output"]> {
    if (this.closed) {
      return Promise.reject(new Error("connection is closed"));
    }
    const id = this.nextId++;
    const request: Request = {
      jsonrpc: "2.0",
      id,
      method,
      ...(params !== null ? { params } : {}),
    };
    return new Promise((resolve, reject) => {
      this.pending.set(id, {
        resolve: resolve as (value: unknown) => void,
        reject,
      });
      this.transport.send(JSON.stringify(request));
    });
  }

  async subscribe<T>(
    topic: Topic,
    onEvent: (value: T) => void,
  ): Promise<{ initial: T; unsubscribe: () => Promise<void> }> {
    const result = await this.call("subscribe", { topic });
    const subId = result.subscription;
    this.subscriptions.set(subId, onEvent as (value: unknown) => void);
    return {
      initial: result.value as T,
      unsubscribe: async () => {
        this.subscriptions.delete(subId);
        if (!this.closed) {
          await this.call("unsubscribe", { subscription: subId }).catch(() => {});
        }
      },
    };
  }

  onClose(listener: (reason?: string) => void): () => void {
    this.closeListeners.add(listener);
    return () => this.closeListeners.delete(listener);
  }

  close(): void {
    this.handleClose("closed locally");
    this.transport.close();
  }

  private handleLine(raw: string): void {
    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(raw) as Record<string, unknown>;
    } catch {
      return;
    }

    if (typeof parsed.method === "string") {
      if (parsed.method === EVENT && parsed.params && typeof parsed.params === "object") {
        const event = parsed.params as Event;
        const listener = this.subscriptions.get(event.subscription);
        if (listener) {
          listener(event.value);
        }
      }
      return;
    }

    const response = parsed as unknown as Response;
    if (response.id === null || response.id === undefined) {
      if (response.error) {
        const err = new RpcClientError(response.error);
        this.failPending(err);
      }
      return;
    }
    const entry = this.pending.get(response.id);
    if (!entry) return;
    this.pending.delete(response.id);
    if (response.error) {
      entry.reject(new RpcClientError(response.error));
    } else {
      entry.resolve(response.result ?? null);
    }
  }

  private handleClose(reason?: string): void {
    if (this.closed) return;
    this.closed = true;
    clearInterval(this.heartbeat);
    this.unsubLine();
    this.unsubClose();
    this.subscriptions.clear();
    this.failPending(new Error(reason ?? "connection closed"));
    for (const listener of this.closeListeners) {
      listener(reason);
    }
  }

  private failPending(error: Error): void {
    for (const entry of this.pending.values()) {
      entry.reject(error);
    }
    this.pending.clear();
  }
}
