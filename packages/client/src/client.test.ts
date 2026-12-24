import { describe, expect, test } from "bun:test";
import type { Session } from "@mino/proto";
import {
  applyTranscriptEvent,
  buildInbox,
  Connection,
  createTranscript,
  type FrameTransport,
  type KnownHost,
  OutlineBuilder,
  urgentDotOf,
} from "./index";

function makeSession(overrides: Partial<Session>): Session {
  return {
    id: "s1",
    title: "Session",
    agent: "claude",
    model: "opus",
    status: "idle",
    is_unread: false,
    is_archived: false,
    is_pinned: false,
    queued: [],
    updated_at_ms: 100,
    ...overrides,
  };
}

describe("@mino/client inbox & outline", () => {
  test("buckets needs_you, working, idle, sorts pinned first, and hides archived by default", () => {
    const hosts: KnownHost[] = [
      {
        id: "local",
        name: "Mac",
        os: "macos",
        isLocal: true,
        state: "connected",
        seenAtMs: 1000,
        status: null,
        settings: null,
        isUpdateWaiting: false,
        projects: [{ id: "p1", name: "mino", path: "/tmp/mino" }],
        agents: [],
        sessions: [
          makeSession({ id: "idle-new", status: "idle", updated_at_ms: 500 }),
          makeSession({ id: "idle-pin", status: "idle", is_pinned: true, updated_at_ms: 100 }),
          makeSession({ id: "archived", status: "question", is_archived: true, updated_at_ms: 999 }),
          makeSession({ id: "work", status: "working", project: "p1", updated_at_ms: 200 }),
          makeSession({ id: "ask", status: "question", updated_at_ms: 300 }),
        ],
      },
    ];

    const sections = buildInbox(hosts, false);
    expect(sections.map((s) => s.attention)).toEqual(["needs_you", "working", "idle"]);
    expect(sections[0].items.map((i) => i.session.id)).toEqual(["ask"]);
    expect(sections[1].items[0].project).toBe("mino");
    expect(sections[2].items.map((i) => i.session.id)).toEqual(["idle-pin", "idle-new"]);
    expect(urgentDotOf(sections[0].items)).toBe("question");

    const withArchived = buildInbox(hosts, true);
    expect(withArchived[0].items.map((i) => i.session.id)).toContain("archived");
  });

  test("builds incremental turn outlines with folded work blocks and looked step groups", () => {
    const transcript = createTranscript();
    const builder = new OutlineBuilder();
    const changed = applyTranscriptEvent(transcript, {
      kind: "snapshot",
      entries: [
        { id: 1, turn: 1, kind: "message", text: "Fix it", is_read: true },
        { id: 2, turn: 1, kind: "step", action: "read", target: "a.rs", status: "done" },
        { id: 3, turn: 1, kind: "step", action: "search", target: "foo", status: "done" },
        { id: 4, turn: 1, kind: "step", action: "edit", target: "a.rs", status: "done", added: 4, removed: 1 },
        { id: 5, turn: 1, kind: "text", text: "Done!" },
      ],
      turns: [
        {
          id: 1,
          started_at_ms: 1000,
          end: { at_ms: 19000, outcome: { kind: "done" } },
          changes: [{ path: "a.rs", added: 4, removed: 1 }],
        },
      ],
      has_earlier: false,
    });

    const delta = builder.update(transcript, changed);
    expect(delta.turns).toHaveLength(1);
    const turn = delta.turns[0];
    expect(turn.rows.map((r) => r.kind)).toEqual(["message", "work", "text"]);
    const work = turn.rows[1];
    expect(work.kind).toBe("work");
    if (work.kind === "work") {
      expect(work.label).toEqual({ kind: "worked", durationMs: 18000 });
      expect(work.blocks[0].kind).toBe("steps");
      if (work.blocks[0].kind === "steps") {
        expect(work.blocks[0].groups.map((g) => g.kind)).toEqual(["looked", "single"]);
      }
    }
  });

  test("shows images above the reply, out of the folded work", () => {
    const transcript = createTranscript();
    const builder = new OutlineBuilder();
    const image = { id: "i1", media_type: "image/png", caption: "Home", width: 1280, height: 800 };
    const ran = { turn: 1, kind: "step", action: "run", target: "bun dev", status: "done" } as const;
    const changed = applyTranscriptEvent(transcript, {
      kind: "snapshot",
      entries: [
        { id: 1, turn: 1, kind: "message", text: "Go", is_read: true },
        { id: 2, ...ran },
        { id: 3, turn: 1, kind: "images", images: [image] },
        { id: 4, ...ran },
        { id: 5, turn: 1, kind: "text", text: "Done" },
      ],
      turns: [{ id: 1, started_at_ms: 1000 }],
    });

    const [running] = builder.update(transcript, changed).turns;
    expect(running.rows.map((row) => row.kind)).toEqual(["message", "steps", "images", "steps", "text"]);

    const end = { at_ms: 2000, outcome: { kind: "done" } } as const;
    const ended = applyTranscriptEvent(transcript, { kind: "turn", turn: { id: 1, started_at_ms: 1000, end } });
    const [finished] = builder.update(transcript, ended).turns;
    expect(finished.rows.map((row) => row.kind)).toEqual(["message", "work", "images", "text"]);
  });

  test("keeps every running agent visible", () => {
    const transcript = createTranscript();
    const builder = new OutlineBuilder();
    const agent = (id: number, status: "running" | "done") =>
      ({
        id,
        turn: 1,
        kind: "step",
        action: "use",
        target: `Agent ${id}`,
        status,
        subagent: { id: `a${id}`, started_at_ms: 1000 },
      }) as const;
    const changed = applyTranscriptEvent(transcript, {
      kind: "snapshot",
      entries: [
        { id: 1, turn: 1, kind: "message", text: "Go", is_read: true },
        agent(2, "done"),
        agent(3, "running"),
        agent(4, "running"),
        { id: 5, turn: 1, kind: "message", text: "Meanwhile", is_read: true },
      ],
      turns: [{ id: 1, started_at_ms: 1000 }],
    });

    const [turn] = builder.update(transcript, changed).turns;
    expect(turn.rows.map((row) => row.kind)).toEqual(["message", "work", "agents", "message"]);
    const agents = turn.rows[2];
    expect(agents.kind === "agents" && agents.steps.map((step) => step.id)).toEqual([3, 4]);
    expect(turn.running?.id).toBe(4);
  });

  test("correlates JSON-RPC requests and routes subscription events", async () => {
    const emit = { line: undefined as ((line: string) => void) | undefined };
    const sent: string[] = [];
    const transport: FrameTransport = {
      send: (line) => {
        sent.push(line);
        const req = JSON.parse(line) as { id: number; method: string };
        if (req.method === "ping") {
          emit.line?.(JSON.stringify({ jsonrpc: "2.0", id: req.id, result: "pong" }));
        } else if (req.method === "subscribe") {
          emit.line?.(
            JSON.stringify({ jsonrpc: "2.0", id: req.id, result: { subscription: 7, value: { n: 1 } } }),
          );
        }
      },
      onLine: (cb) => {
        emit.line = cb;
        return () => {
          emit.line = undefined;
        };
      },
      onClose: () => () => {},
      close: () => {},
    };

    const conn = new Connection(transport);
    expect(await conn.call("ping", null)).toBe("pong");
    const received: unknown[] = [];
    await conn.subscribe<{ n: number }>("daemon", (v) => received.push(v));
    expect(received).toEqual([{ n: 1 }]);
    emit.line?.(
      JSON.stringify({ jsonrpc: "2.0", method: "event", params: { subscription: 7, value: { n: 2 } } }),
    );
    expect(received).toEqual([{ n: 1 }, { n: 2 }]);
  });

  test("closes a connection that stops answering", async () => {
    let isAnswering = true;
    let receive: (line: string) => void = () => {};
    const transport: FrameTransport = {
      send: (line) => {
        const { id } = JSON.parse(line) as { id: number };
        if (isAnswering) receive(JSON.stringify({ jsonrpc: "2.0", id, result: "pong" }));
      },
      onLine: (listener) => {
        receive = listener;
        return () => {};
      },
      onClose: () => () => {},
      close: () => {},
    };
    const conn = new Connection(transport);
    let isClosed = false;
    conn.onClose(() => {
      isClosed = true;
    });

    conn.keepAlive(5, 20);
    await Bun.sleep(60);
    expect(isClosed).toBe(false);

    isAnswering = false;
    await Bun.sleep(60);
    expect(isClosed).toBe(true);
  });
});
