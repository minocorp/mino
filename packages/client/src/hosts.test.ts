import { afterEach, describe, expect, it, vi } from "vitest";

import { FakeDaemon, type Request } from "./fake-daemon";
import { Hosts, LOCAL_HOST, type HostCache } from "./hosts";
import type { OpenLink } from "./link";
import type { Host, Session } from "./protocol";

const client = { name: "test", version: "0" };
const opened: Hosts[] = [];

function session(id: string): Session {
  return {
    id,
    title: id,
    agent: "claude",
    model: "opus",
    status: "idle",
    is_unread: false,
    updated_at_ms: 1,
  };
}

function machine(sessions: Session[], hosts: Host[] = []): FakeDaemon {
  const results: Record<string, unknown> = {
    initialize: { revision: 1, daemon: client },
    "hosts/list": hosts,
    "agents/list": [],
  };
  const answer = (request: Request) => {
    if (request.method !== "subscribe") {
      return results[request.method] ?? null;
    }
    const { topic } = request.params as { topic: unknown };
    if (typeof topic === "object") {
      return { subscription: 9, value: { kind: "snapshot", entries: [], turns: [] } };
    }
    return { subscription: 1, value: topic === "sessions" ? sessions : [] };
  };
  return new FakeDaemon((request) => [{ jsonrpc: "2.0", id: request.id, result: answer(request) }]);
}

function connect(machines: Record<string, FakeDaemon>, cache: HostCache = memory()): Hosts {
  const open: OpenLink = (endpoint, handlers) => {
    const daemon = machines[endpoint];
    return daemon ? daemon.open(endpoint, handlers) : Promise.reject(new Error("unreachable"));
  };
  const hosts = new Hosts(open, client, cache);
  opened.push(hosts);
  return hosts;
}

function memory(): HostCache {
  let saved: string | null = null;
  return {
    load: () => saved,
    save: (text) => {
      saved = text;
    },
  };
}

const desk: Host = {
  node: "n-desk",
  name: "Mac mini",
  os: "macOS",
  self: false,
  endpoints: [{ kind: "tailnet", address: "100.64.0.2" }],
};
const laptop: Host = { node: "n-laptop", name: "MacBook Pro", os: "macOS", self: true, endpoints: [] };

afterEach(() => {
  for (const hosts of opened.splice(0)) {
    hosts.dispose();
  }
});

describe("Hosts", () => {
  it("joins the other machines this one knows about", async () => {
    const hosts = connect({
      local: machine([session("here")], [laptop, desk]),
      "100.64.0.2": machine([session("there")]),
    });

    await vi.waitFor(() => expect(hosts.all.get()).toHaveLength(2));
    await vi.waitFor(() => expect(hosts.all.get()[1].isOffline).toBe(false));

    expect(hosts.all.get()).toMatchObject([
      { id: LOCAL_HOST, name: "MacBook Pro", isLocal: true, sessions: [{ id: "here" }] },
      { id: "n-desk", name: "Mac mini", isLocal: false, sessions: [{ id: "there" }] },
    ]);
  });

  it("keeps the last known sessions of an unreachable machine", async () => {
    const cache = memory();
    const before = connect(
      { local: machine([], [laptop, desk]), "100.64.0.2": machine([session("there")]) },
      cache,
    );
    await vi.waitFor(() => expect(before.all.get()[1]?.sessions).toHaveLength(1));

    const after = connect({ local: machine([], [laptop]) }, cache);

    expect(after.all.get()[1]).toMatchObject({
      name: "Mac mini",
      isOffline: true,
      sessions: [{ id: "there" }],
    });
  });

  it("marks a machine offline when its link drops", async () => {
    const local = machine([session("here")]);
    const hosts = connect({ local });
    await vi.waitFor(() => expect(hosts.all.get()[0].sessions).toHaveLength(1));

    local.drop("closed");

    expect(hosts.all.get()[0]).toMatchObject({ isOffline: true, sessions: [{ id: "here" }] });
  });

  it("follows a transcript while it is watched", async () => {
    const local = machine([session("here")]);
    const hosts = connect({ local });
    await vi.waitFor(() => expect(hosts.link(LOCAL_HOST).state).toBe("connected"));

    const stop = hosts.watchTranscript(LOCAL_HOST, "here");
    const transcript = hosts.transcript(LOCAL_HOST, "here");
    await vi.waitFor(() => expect(transcript.get()).not.toBeNull());
    const entry = { id: 1, turn: 1, kind: "text", text: "hi" };
    local.emit({
      jsonrpc: "2.0",
      method: "event",
      params: { subscription: 9, value: { kind: "entry", entry } },
    });

    expect(transcript.get()?.entries).toEqual([entry]);
    stop();
  });

  it("keeps watching a machine whose address changes", async () => {
    const moved = machine([session("there")]);
    const found = [laptop, desk];
    const hosts = connect({
      local: machine([], found),
      "100.64.0.2": machine([session("there")]),
      "100.64.0.3": moved,
    });
    await vi.waitFor(() => expect(hosts.all.get()[1]?.isOffline).toBe(false));
    const stop = hosts.watchTranscript("n-desk", "there");

    found[1] = { ...desk, endpoints: [{ kind: "tailnet", address: "100.64.0.3" }] };
    await hosts.discover();

    const topics = () => moved.requests.map((request) => request.params);
    await vi.waitFor(() => expect(topics()).toContainEqual({ topic: { session: "there" } }));
    stop();
  });

  it("forgets transcripts nobody looked at recently", async () => {
    const local = machine([session("here")]);
    const hosts = connect({ local });
    await vi.waitFor(() => expect(hosts.link(LOCAL_HOST).state).toBe("connected"));

    const first = hosts.transcript(LOCAL_HOST, "s0");
    for (let index = 0; index < 7; index += 1) {
      hosts.watchTranscript(LOCAL_HOST, `s${index}`)();
    }

    expect(hosts.transcript(LOCAL_HOST, "s0")).not.toBe(first);
    expect(hosts.transcript(LOCAL_HOST, "s6")).toBe(hosts.transcript(LOCAL_HOST, "s6"));
  });

  it("never forgets a transcript while it is watched", async () => {
    const local = machine([session("here")]);
    const hosts = connect({ local });
    await vi.waitFor(() => expect(hosts.link(LOCAL_HOST).state).toBe("connected"));

    const stop = hosts.watchTranscript(LOCAL_HOST, "open");
    const open = hosts.transcript(LOCAL_HOST, "open");
    for (let index = 0; index < 10; index += 1) {
      hosts.watchTranscript(LOCAL_HOST, `s${index}`)();
    }

    expect(hosts.transcript(LOCAL_HOST, "open")).toBe(open);
    stop();
  });
});
