import { expect, test } from "bun:test";
import { buildInbox, type KnownHost } from "@mino/client";
import type { Session } from "@mino/proto";
import { sessionKey } from "@mino/state";

import { groupSessions, type HeldItem } from "./groupSessions";

const session = (id: string, fields: Partial<Session> = {}): Session => ({
  id,
  title: id,
  agent: "claude",
  model: "opus",
  status: "idle",
  is_unread: false,
  updated_at_ms: 0,
  ...fields,
});

const inbox = (sessions: Session[], showArchived = false) =>
  buildInbox([host(sessions)], showArchived).flatMap((section) => section.items);

const host = (sessions: Session[]): KnownHost => ({
  id: "local",
  name: "Mac",
  os: "darwin",
  isLocal: true,
  state: "connected",
  seenAtMs: 0,
  status: null,
  settings: null,
  isUpdateWaiting: false,
  projects: [{ id: "p1", name: "mino", path: "/mino" }],
  sessions,
  agents: [],
});

const options = { groupBy: "status", sortBy: "updated", held: [] as HeldItem[] } as const;
const outline = (groups: ReturnType<typeof groupSessions>) =>
  groups.map((group) => [group.label, group.items.map((item) => item.session.id)]);

test("orders status groups by urgency and drops empty ones", () => {
  const items = inbox([session("idle"), session("asks", { status: "question" })]);
  expect(outline(groupSessions(items, options))).toEqual([
    ["Needs you", ["asks"]],
    ["Idle", ["idle"]],
  ]);
});

test("keeps an opened session in the group it was opened from", () => {
  const items = inbox([session("read")]);
  const held: HeldItem[] = [{ key: sessionKey("local", "read"), attention: "needs_you" }];
  expect(outline(groupSessions(items, { ...options, held }))).toEqual([["Finished", ["read"]]]);
});

test("moves an opened session once it starts working, unless it is being renamed", () => {
  const items = inbox([session("busy", { status: "working" })]);
  const place: HeldItem = { key: sessionKey("local", "busy"), attention: "idle" };
  expect(outline(groupSessions(items, { ...options, held: [place] }))).toEqual([["Working", ["busy"]]]);
  const held = [{ ...place, isRenaming: true }];
  expect(outline(groupSessions(items, { ...options, held }))).toEqual([["Idle", ["busy"]]]);
});

test("lists archived sessions last and only on request", () => {
  const sessions = [session("old", { is_archived: true, is_unread: true }), session("new")];
  expect(outline(groupSessions(inbox(sessions), options))).toEqual([["Idle", ["new"]]]);
  expect(outline(groupSessions(inbox(sessions, true), options))).toEqual([
    ["Idle", ["new"]],
    ["Archived", ["old"]],
  ]);
});

test("groups by project with pinned sessions first", () => {
  const items = inbox([
    session("b", { project: "p1", updated_at_ms: 2 }),
    session("a", { project: "p1", is_pinned: true, updated_at_ms: 1 }),
    session("loose"),
  ]);
  expect(outline(groupSessions(items, { ...options, groupBy: "project" }))).toEqual([
    ["mino", ["a", "b"]],
    ["No project", ["loose"]],
  ]);
});
