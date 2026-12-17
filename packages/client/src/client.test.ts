import { describe, expect, it, vi } from "vitest";

import { Connection } from "./connection";
import { HostLink, type LinkState } from "./host-link";
import type { LinkHandlers, OpenLink } from "./link";

type Request = { id: number; method: string; params?: unknown };
type Responder = (request: Request) => unknown[];

class FakeDaemon {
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

const ignoreClose = () => undefined;

describe("Connection", () => {
  it("matches responses by id in any order", async () => {
    const daemon = new FakeDaemon();
    const connection = await Connection.open(daemon.open, "local", ignoreClose);
    const first = connection.request<string>("ping");
    const second = connection.request<string>("ping");
    daemon.emit(
      { jsonrpc: "2.0", id: 2, result: "second" },
      { jsonrpc: "2.0", id: 1, result: "first" },
    );
    await expect(first).resolves.toBe("first");
    await expect(second).resolves.toBe("second");
  });

  it("delivers an event sent right after the subscribe response", async () => {
    const daemon = new FakeDaemon();
    const connection = await Connection.open(daemon.open, "local", ignoreClose);
    const values: unknown[] = [];
    const subscribed = connection.subscribe("daemon", (value) => values.push(value));
    daemon.emit(
      { jsonrpc: "2.0", id: 1, result: { subscription: 7, value: "snapshot" } },
      { jsonrpc: "2.0", method: "event", params: { subscription: 7, value: "update" } },
    );
    await expect(subscribed).resolves.toBe(7);
    expect(values).toEqual(["snapshot", "update"]);
  });

  it("ignores unknown notifications", async () => {
    const daemon = new FakeDaemon();
    const connection = await Connection.open(daemon.open, "local", ignoreClose);
    const pong = connection.request<string>("ping");
    daemon.emit(
      { jsonrpc: "2.0", method: "sessions/changed", params: {} },
      { jsonrpc: "2.0", id: 1, result: "pong", later: true },
    );
    await expect(pong).resolves.toBe("pong");
  });

  it("fails pending requests with the error the daemon sent before closing", async () => {
    const daemon = new FakeDaemon();
    const connection = await Connection.open(daemon.open, "100.64.0.2", ignoreClose);
    const pending = connection.request("daemon/status");
    daemon.emit({
      jsonrpc: "2.0",
      id: null,
      error: { code: -32001, message: "guest@example.com is not an owner of this machine" },
    });
    daemon.drop("closed");
    await expect(pending).rejects.toMatchObject({ code: -32001 });
  });
});

describe("HostLink", () => {
  it("reconnects and resubscribes after the link drops", async () => {
    const daemon: FakeDaemon = new FakeDaemon((request) => {
      if (request.method === "initialize") {
        const daemonPeer = { name: "mino-daemon", version: "0" };
        return [{ jsonrpc: "2.0", id: request.id, result: { revision: 1, daemon: daemonPeer } }];
      }
      if (request.method === "subscribe") {
        const result = { subscription: 1, value: { link: daemon.opened } };
        return [{ jsonrpc: "2.0", id: request.id, result }];
      }
      return [];
    });
    const host = new HostLink("local", daemon.open, { name: "test", version: "0" });
    const states: LinkState[] = [];
    const values: unknown[] = [];
    host.onState((state) => states.push(state));
    host.subscribe("daemon", (value) => values.push(value));

    await vi.waitFor(() => expect(host.state).toBe("connected"));
    daemon.drop("daemon restarted");
    expect(host.state).toBe("offline");
    await vi.waitFor(() => expect(host.state).toBe("connected"), { timeout: 3000 });

    expect(values).toEqual([{ link: 1 }, { link: 2 }]);
    expect(states).toEqual(["connecting", "connected", "offline", "connecting", "connected"]);
    expect(daemon.requests.map((request) => request.method)).toEqual([
      "initialize",
      "subscribe",
      "initialize",
      "subscribe",
    ]);
    host.dispose();
  });

  it("stops delivering values after unsubscribing", async () => {
    const daemon = new FakeDaemon((request) =>
      request.method === "subscribe"
        ? [{ jsonrpc: "2.0", id: request.id, result: { subscription: 3, value: "snapshot" } }]
        : [{ jsonrpc: "2.0", id: request.id, result: null }],
    );
    const host = new HostLink("local", daemon.open, { name: "test", version: "0" });
    const values: unknown[] = [];
    const unsubscribe = host.subscribe("daemon", (value) => values.push(value));
    await vi.waitFor(() => expect(host.state).toBe("connected"));

    unsubscribe();
    daemon.emit({ jsonrpc: "2.0", method: "event", params: { subscription: 3, value: "late" } });

    expect(values).toEqual(["snapshot"]);
    expect(daemon.requests.at(-1)).toMatchObject({ method: "unsubscribe", params: { subscription: 3 } });
    host.dispose();
  });
});
