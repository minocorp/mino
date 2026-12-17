import type { LinkHandlers, OpenLink } from "./link";

export type Request = { id: number; method: string; params?: unknown };
export type Responder = (request: Request) => unknown[];

export class FakeDaemon {
  readonly requests: Request[] = [];
  opened = 0;
  readonly #respond: Responder;
  #handlers: LinkHandlers | null = null;

  constructor(respond: Responder = () => []) {
    this.#respond = respond;
  }

  readonly open: OpenLink = async (_endpoint, handlers) => {
    this.opened += 1;
    this.#handlers = handlers;
    return {
      send: async (line) => {
        const request = JSON.parse(line) as Request;
        this.requests.push(request);
        const replies = this.#respond(request);
        queueMicrotask(() => this.emit(...replies));
      },
      close: () => undefined,
    };
  };

  emit(...messages: unknown[]): void {
    for (const message of messages) {
      this.#current().onLine(JSON.stringify(message));
    }
  }

  drop(reason: string): void {
    this.#current().onClosed(reason);
  }

  #current(): LinkHandlers {
    if (!this.#handlers) {
      throw new Error("no link is open");
    }
    return this.#handlers;
  }
}
