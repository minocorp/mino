import { afterEach, describe, expect, it, vi } from "vitest";

import { Connection } from "./connection";
import { FakeDaemon } from "./fake-daemon";
import { HostLink, type LinkState } from "./host-link";
import { isUnknownMethod } from "./jsonrpc";

const ignoreClose = () => undefined;

describe("Connection", () => {
  it("matches responses by id in any order", async () => {
    const daemon = new FakeDaemon();
    const connection = await Connection.open(daemon.open, "local", ignoreClose);
    const first = connection.request("ping");
    const second = connection.request("ping");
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
    const pong = connection.request("ping");
    daemon.emit(
      { jsonrpc: "2.0", method: "sessions/changed", params: {} },
      { jsonrpc: "2.0", id: 1, result: "pong", later: true },
    );
    await expect(pong).resolves.toBe("pong");
  });

  it("tells a method the daemon does not know from other failures", async () => {
    const daemon = new FakeDaemon();
    const connection = await Connection.open(daemon.open, "local", ignoreClose);
    const missing = connection.request("sessions/uncommitted", { id: "s1" });
    const failed = connection.request("ping");
    daemon.emit(
      { jsonrpc: "2.0", id: 1, error: { code: -32601, message: "unknown method: sessions/uncommitted" } },
      { jsonrpc: "2.0", id: 2, error: { code: -32603, message: "failed" } },
    );
    await expect(missing.catch(isUnknownMethod)).resolves.toBe(true);
    await expect(failed.catch(isUnknownMethod)).resolves.toBe(false);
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
  afterEach(() => {
    vi.useRealTimers();
  });

  it("attaches a subscription made while it is connecting", async () => {
    const values: unknown[] = [];
    const daemon: FakeDaemon = new FakeDaemon((request) => {
      if (daemon.requests.length === 2) {
        host.subscribe("projects", (value) => values.push(value));
      }
      const result = { subscription: request.id, value: request.params };
      return [{ jsonrpc: "2.0", id: request.id, result }];
    });
    const host = new HostLink("local", daemon.open, { name: "test", version: "0" });
    host.subscribe("sessions", (value) => values.push(value));

    await vi.waitFor(() => expect(host.state).toBe("connected"));
    expect(values).toHaveLength(2);
    expect(values).toEqual(expect.arrayContaining([{ topic: "sessions" }, { topic: "projects" }]));
    host.dispose();
  });

  it("tries again when the daemon never answers", async () => {
    vi.useFakeTimers();
    const daemon: FakeDaemon = new FakeDaemon((request) =>
      daemon.opened === 1 ? [] : [{ jsonrpc: "2.0", id: request.id, result: null }],
    );
    const host = new HostLink("local", daemon.open, { name: "test", version: "0" });

    await vi.advanceTimersByTimeAsync(10_000);
    expect(host.state).toBe("offline");
    await vi.advanceTimersByTimeAsync(1_000);
    expect(host.state).toBe("connected");
    host.dispose();
  });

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
