import { beforeEach, expect, test } from "bun:test";
import type { Session } from "@mino/proto";

globalThis.window ??= { localStorage: { getItem: () => null, setItem: () => {} }, addEventListener: () => {} } as never;
const { minoStore } = await import("./store");
const { getNextNeededItem } = await import("./sidebar");

const session = (id: string, age: number, fields: Partial<Session> = {}): Session => ({
  id,
  title: id,
  agent: "claude",
  model: "opus",
  status: "idle",
  is_unread: false,
  updated_at_ms: 1000 - age,
  ...fields,
});

const setSessions = (sessions: Session[]) =>
  minoStore.getState().setHosts([
    {
      id: "local",
      name: "Mac",
      os: "darwin",
      isLocal: true,
      state: "connected",
      seenAtMs: 0,
      projects: [],
      sessions,
      agents: [],
    },
  ]);

const open = (sessionId: string) => minoStore.getState().navigate({ kind: "session", host: "local", sessionId });

beforeEach(() => {
  minoStore.setState({ route: { kind: "newSession" }, groupBy: "status", collapsedGroups: {}, showArchived: false });
});

test("steps through every session that needs you and wraps around", () => {
  setSessions([
    session("a", 0, { status: "question" }),
    session("b", 1, { status: "question" }),
    session("c", 2, { status: "question" }),
    session("idle", 3),
  ]);
  const visited = Array.from({ length: 4 }, () => {
    const id = getNextNeededItem()?.session.id ?? "";
    open(id);
    return id;
  });
  expect(visited).toEqual(["a", "b", "c", "a"]);
});
