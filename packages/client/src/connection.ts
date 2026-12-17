import { ClientError, isRpcError, parseMessage, type RpcError } from "./jsonrpc";
import type { Link, OpenLink } from "./link";
import { isEvent, isSubscribeResult, type MethodName, type Output, type Params, type Topic } from "./protocol";

export type Listener = (value: unknown) => void;

type Pending = {
  accept: (result: unknown) => unknown;
  resolve: (value: unknown) => void;
  reject: (error: ClientError) => void;
};

export class Connection {
  readonly #pending = new Map<number, Pending>();
  readonly #listeners = new Map<number, Listener>();
  readonly #onClosed: (connection: Connection, error: ClientError) => void;
  #link: Link | null = null;
  #nextId = 1;
  #failure: RpcError | null = null;
  #closed: ClientError | null = null;

  private constructor(onClosed: (connection: Connection, error: ClientError) => void) {
    this.#onClosed = onClosed;
  }

  static async open(
    open: OpenLink,
    endpoint: string,
    onClosed: (connection: Connection, error: ClientError) => void,
  ): Promise<Connection> {
    const connection = new Connection(onClosed);
    connection.#link = await open(endpoint, {
      onLine: (line) => connection.#receive(line),
      onClosed: (reason) => connection.#close(new ClientError(`connection closed: ${reason}`)),
    });
    return connection;
  }

  request<M extends MethodName>(method: M, ...params: Params<M>): Promise<Output<M>> {
    return this.#send(method, params.at(0), (result) => result as Output<M>);
  }

  subscribe(topic: Topic, listener: Listener): Promise<number> {
    return this.#send("subscribe", { topic }, (result) => {
      if (!isSubscribeResult(result)) {
        throw new ClientError("invalid subscribe result");
      }
      this.#listeners.set(result.subscription, listener);
      listener(result.value);
      return result.subscription;
    });
  }

  async unsubscribe(subscription: number): Promise<void> {
    this.#listeners.delete(subscription);
    await this.request("unsubscribe", { subscription });
  }

  close(): void {
    this.#link?.close();
    this.#close(new ClientError("connection closed"));
  }

  #send<T>(method: MethodName, params: unknown, accept: (result: unknown) => T): Promise<T> {
    const link = this.#link;
    if (this.#closed || !link) {
      return Promise.reject(this.#closed ?? new ClientError("connection is not open"));
    }
    const id = this.#nextId++;
    const message =
      params === undefined ? { jsonrpc: "2.0", id, method } : { jsonrpc: "2.0", id, method, params };
    return new Promise<T>((resolve, reject) => {
      this.#pending.set(id, { accept, resolve: (value) => resolve(value as T), reject });
      link.send(JSON.stringify(message)).catch((error: unknown) => {
        this.#close(new ClientError(`failed to send: ${String(error)}`));
      });
    });
  }

  #receive(line: string): void {
    const message = parseMessage(line);
    if (!message) {
      return;
    }
    if (typeof message.method === "string") {
      this.#notify(message.method, message.params);
      return;
    }
    if (typeof message.id !== "number") {
      if (isRpcError(message.error)) {
        this.#failure = message.error;
      }
      return;
    }
    const pending = this.#pending.get(message.id);
    if (!pending) {
      return;
    }
    this.#pending.delete(message.id);
    if (isRpcError(message.error)) {
      pending.reject(ClientError.from(message.error));
      return;
    }
    try {
      pending.resolve(pending.accept(message.result ?? null));
    } catch (error) {
      pending.reject(error instanceof ClientError ? error : new ClientError(String(error)));
    }
  }

  #notify(method: string, params: unknown): void {
    if (method !== "event" || !isEvent(params)) {
      return;
    }
    this.#listeners.get(params.subscription)?.(params.value);
  }

  #close(error: ClientError): void {
    if (this.#closed) {
      return;
    }
    const reason = this.#failure ? ClientError.from(this.#failure) : error;
    this.#closed = reason;
    for (const pending of this.#pending.values()) {
      pending.reject(reason);
    }
    this.#pending.clear();
    this.#listeners.clear();
    this.#onClosed(this, reason);
  }
}
