import type { RpcError, RpcResponse } from "./jsonrpc";
import type { Transport } from "./transport";

export type StatusResult = {
  version: string;
  pid: number;
  clients: number;
  uptime_secs: number;
};

export class ClientError extends Error {
  readonly code: number;

  constructor(error: RpcError) {
    super(error.message);
    this.code = error.code;
  }
}

export class Client {
  readonly #transport: Transport;
  #nextId = 1;

  constructor(transport: Transport) {
    this.#transport = transport;
  }

  async #call<T>(method: string): Promise<T> {
    const response: RpcResponse = await this.#transport({ id: this.#nextId++, method });
    if (response.error) {
      throw new ClientError(response.error);
    }
    return response.result as T;
  }

  status(): Promise<StatusResult> {
    return this.#call<StatusResult>("daemon/status");
  }

  stop(): Promise<void> {
    return this.#call<void>("daemon/stop");
  }
}

export function createClient(transport: Transport): Client {
  return new Client(transport);
}
