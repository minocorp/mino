import { Connection } from "./connection";
import { ClientError } from "./jsonrpc";
import type { OpenLink } from "./link";
import {
  REVISION,
  type Host,
  type InitializeResult,
  type Peer,
  type Status,
  type TailscaleStatus,
  type Topic,
} from "./protocol";

export type LinkState = "connecting" | "connected" | "offline";

const PING_INTERVAL_MS = 15_000;
const PING_TIMEOUT_MS = 10_000;
const RETRY_MIN_MS = 500;
const RETRY_MAX_MS = 10_000;

type Subscription = {
  topic: Topic;
  listener: (value: unknown) => void;
  remote: number | null;
};

export class HostLink {
  readonly endpoint: string;
  readonly #open: OpenLink;
  readonly #client: Peer;
  readonly #subscriptions = new Set<Subscription>();
  readonly #stateListeners = new Set<(state: LinkState) => void>();
  #state: LinkState = "connecting";
  #connection: Connection | null = null;
  #retries = 0;
  #retryTimer: ReturnType<typeof setTimeout> | undefined;
  #pingTimer: ReturnType<typeof setInterval> | undefined;
  #disposed = false;

  constructor(endpoint: string, open: OpenLink, client: Peer) {
    this.endpoint = endpoint;
    this.#open = open;
    this.#client = client;
    void this.#connect();
  }

  get state(): LinkState {
    return this.#state;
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

  request<T>(method: string, params?: unknown): Promise<T> {
    if (!this.#connection) {
      return Promise.reject(new ClientError(`${this.endpoint} is ${this.#state}`));
    }
    return this.#connection.request<T>(method, params);
  }

  status(): Promise<Status> {
    return this.request<Status>("daemon/status");
  }

  stop(): Promise<null> {
    return this.request<null>("daemon/stop");
  }

  hosts(): Promise<Host[]> {
    return this.request<Host[]>("hosts/list");
  }

  enableTailscale(owners?: string[]): Promise<TailscaleStatus> {
    return this.request<TailscaleStatus>("tailscale/enable", owners === undefined ? {} : { owners });
  }

  disableTailscale(): Promise<TailscaleStatus> {
    return this.request<TailscaleStatus>("tailscale/disable");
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
    try {
      const connection = await this.#establish();
      if (this.#disposed) {
        connection.close();
        return;
      }
      this.#connection = connection;
      this.#retries = 0;
      this.#pingTimer = setInterval(() => void this.#keepAlive(connection), PING_INTERVAL_MS);
      this.#setState("connected");
    } catch {
      this.#retry();
    }
  }

  async #establish(): Promise<Connection> {
    const connection = await Connection.open(this.#open, this.endpoint, (closed) => this.#lost(closed));
    try {
      await connection.request<InitializeResult>("initialize", {
        client: this.#client,
        revision: REVISION,
      });
      await Promise.all(
        [...this.#subscriptions].map((subscription) => this.#attach(connection, subscription)),
      );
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
      await withTimeout(connection.request<string>("ping"), PING_TIMEOUT_MS);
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
