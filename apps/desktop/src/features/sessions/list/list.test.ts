import { describe, expect, it } from "vitest";

import type { KnownHost, Session } from "@mino/client";

import { groupSessions, listSessions, searchSessions } from "./list";

const session = (id: string, change: Partial<Session> = {}): Session => ({
  id,
  title: id,
  agent: "claude",
  model: "opus",
  status: "idle",
  is_unread: false,
  updated_at_ms: 0,
  ...change,
});

const host = (id: string, sessions: Session[], change: Partial<KnownHost> = {}): KnownHost => ({
  id,
  name: id,
  isLocal: id === "local",
  isOffline: false,
  seenAtMs: 0,
  sessions,
  projects: [{ id: "p1", name: "shop", path: "/shop" }],
  agents: [],
  ...change,
});

const ids = (items: { session: Session }[]) => items.map((item) => item.session.id);

describe("session list", () => {
  it("merges machines with the latest change first", () => {
    const items = listSessions([
      host("local", [session("old", { updated_at_ms: 1 })]),
      host("desk", [session("new", { updated_at_ms: 9 })]),
    ]);
    expect(ids(items)).toEqual(["new", "old"]);
  });

  it("finds sessions by title, project and machine", () => {
    const items = listSessions([
      host("local", [session("Fix rounding", { project: "p1" }), session("Notes")]),
      host("desk", [session("Backup")]),
    ]);
    expect(ids(searchSessions(items, "round"))).toEqual(["Fix rounding"]);
    expect(ids(searchSessions(items, "SHOP"))).toEqual(["Fix rounding"]);
    expect(ids(searchSessions(items, "desk"))).toEqual(["Backup"]);
  });

  it("puts sessions that wait for you first", () => {
    const items = listSessions([
      host("local", [
        session("idle", { updated_at_ms: 5 }),
        session("working", { updated_at_ms: 4, status: "working" }),
        session("question", { updated_at_ms: 3, status: "question" }),
        session("unread", { updated_at_ms: 2, is_unread: true }),
      ]),
    ]);
    const groups = groupSessions(items, "status", null);
    expect(groups.map((group) => [group.name, ids(group.items)])).toEqual([
      ["Needs you", ["question", "unread"]],
      ["Working", ["working"]],
      ["Idle", ["idle"]],
    ]);
  });

  it("keeps an opened session in its group after it was read", () => {
    const items = listSessions([host("local", [session("read")])]);
    const held = { ref: { host: "local", id: "read" }, group: "Needs you" as const };
    expect(groupSessions(items, "status", held)[0].name).toBe("Needs you");
  });

  it("marks groups of unreachable machines", () => {
    const items = listSessions([host("desk", [session("there")], { isOffline: true })]);
    expect(groupSessions(items, "host", null)).toMatchObject([{ name: "desk", isOffline: true }]);
  });
});
