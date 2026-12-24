import { beforeEach, expect, test } from "bun:test";
import type { Session } from "@mino/proto";

globalThis.window ??= { localStorage: { getItem: () => null, setItem: () => {} }, addEventListener: () => {} } as never;
const { minoStore } = await import("@/shared/model/store");
const { freezeNumbers, getNextNeededItem, getNumberedItem, releaseNumbers } = await import("./sidebar");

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
      status: null,
      settings: null,
      isUpdateWaiting: false,
      projects: [],
      sessions,
      agents: [],
    },
  ]);

const open = (sessionId: string) => minoStore.getState().navigate({ kind: "session", host: "local", sessionId });
const numbered = (count: number) =>
  Array.from({ length: count }, (_, index) => getNumberedItem(index + 1)?.session.id ?? null);

beforeEach(() => {
  releaseNumbers();
  minoStore.setState({ route: { kind: "newSession" }, groupBy: "status", collapsedGroups: {}, showArchived: false });
});

test("numbers sessions as the sidebar shows them", () => {
  setSessions([
    session("idle", 0),
    session("asks", 1, { status: "question" }),
    session("works", 2, { status: "working" }),
  ]);
  expect(numbered(4)).toEqual(["asks", "works", "idle", null]);
  minoStore.setState({ collapsedGroups: { working: true } });
  expect(numbered(3)).toEqual(["asks", "idle", null]);
});

test("keeps frozen numbers on their sessions while the list moves", () => {
  setSessions([session("a", 0, { is_unread: true }), session("b", 1, { is_unread: true })]);
  freezeNumbers();
  setSessions([session("a", 0), session("b", 1, { is_unread: true })]);
  expect(numbered(2)).toEqual(["a", "b"]);
  releaseNumbers();
  expect(numbered(2)).toEqual(["b", "a"]);
});

test("holds a session in place however it was opened", () => {
  setSessions([session("a", 0, { is_unread: true }), session("b", 1, { is_unread: true })]);
  open("a");
  setSessions([session("a", 0), session("b", 1, { is_unread: true })]);
  expect(numbered(2)).toEqual(["a", "b"]);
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
