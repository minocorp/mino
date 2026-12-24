import { expect, test } from "bun:test";
import { buildInbox, type KnownHost } from "@mino/client";
import type { Session } from "@mino/proto";
import { sessionKey } from "@mino/state";

import { groupByProject, groupSessions, type HeldItem } from "./groupSessions";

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

const byProject = (hosts: KnownHost[], sortBy: "updated" | "name" = "updated") =>
  groupByProject(
    buildInbox(hosts).flatMap((section) => section.items),
    hosts,
    sortBy,
  );
const project = (id: string, path: string) => ({ id, name: path.split("/").at(-1) ?? path, path });

test("groups by project with pinned sessions first", () => {
  const sessions = [
    session("b", { project: "p1", updated_at_ms: 2 }),
    session("a", { project: "p1", is_pinned: true, updated_at_ms: 1 }),
    session("loose"),
  ];
  expect(outline(byProject([host(sessions)]))).toEqual([
    ["mino", ["a", "b"]],
    ["No project", ["loose"]],
  ]);
});

test("keeps projects in the order they were added, with or without sessions", () => {
  const sessions = [
    session("loose", { status: "question" }),
    session("asks", { project: "web", status: "question" }),
    session("rests", { project: "shop" }),
  ];
  const projects = [project("shop", "/shop"), project("empty", "/empty"), project("web", "/api")];
  const hosts = [{ ...host(sessions), projects }];
  const expected = [
    ["shop", ["rests"]],
    ["empty", []],
    ["api", ["asks"]],
    ["No project", ["loose"]],
  ];
  expect(outline(byProject(hosts))).toEqual(expected);
  expect(outline(byProject(hosts, "name"))).toEqual(expected);
  expect(byProject(hosts)[1]?.place).toEqual({ host: "local", project: "empty" });
});

test("keeps two folders with the same name on one computer apart", () => {
  const sessions = [session("new", { project: "p1" }), session("old", { project: "p2" })];
  const hosts = [{ ...host(sessions), projects: [project("p1", "/work/shop"), project("p2", "/old/shop")] }];
  expect(byProject(hosts).map(({ path, items }) => [path, items.map((item) => item.session.id)])).toEqual([
    ["/work/shop", ["new"]],
    ["/old/shop", ["old"]],
  ]);
});

test("starts a project's new session where it was last worked on", () => {
  const local = host([session("old", { project: "p1", updated_at_ms: 1 })]);
  const remote: KnownHost = {
    ...host([session("new", { project: "r1", updated_at_ms: 2 })]),
    id: "remote",
    projects: [project("r1", "/srv/mino")],
  };
  const offline: KnownHost = { ...remote, state: "offline" };
  const placeOn = (hosts: KnownHost[]) => byProject(hosts)[0]?.place;
  expect(outline(byProject([local, remote]))).toEqual([["mino", ["new", "old"]]]);
  expect(placeOn([local, remote])).toEqual({ host: "remote", project: "r1" });
  expect(placeOn([local, offline])).toEqual({ host: "local", project: "p1" });
  expect(placeOn([offline])).toBeNull();
  expect(byProject([{ ...offline, sessions: [] }])).toEqual([]);
  expect(placeOn([{ ...host([session("loose")]), projects: [] }])).toEqual({ host: "local", project: null });
});
