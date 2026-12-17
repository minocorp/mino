import { describe, expect, it, vi } from "vitest";

import type { ListItem } from "./list";
import { sessionActions } from "./session-actions";

const item = (change: { isUnread?: boolean; isOffline?: boolean; project?: string }): ListItem => ({
  ref: { host: "local", id: "s1" },
  session: {
    id: "s1",
    title: "Fix rounding",
    agent: "claude",
    model: "opus",
    status: "idle",
    is_unread: change.isUnread ?? false,
    updated_at_ms: 0,
    project: change.project && "p1",
  },
  host: {
    id: "local",
    name: "This computer",
    isLocal: true,
    isOffline: change.isOffline ?? false,
    seenAtMs: 0,
    sessions: [],
    projects: [],
    agents: [],
  },
  project: change.project ?? "No project",
});

const commands = { startBeside: vi.fn(), markRead: vi.fn(), rename: vi.fn(), remove: vi.fn() };

const labels = (listed: ListItem) =>
  sessionActions(listed, commands).map((group) => group.map(({ label }) => label));

describe("session actions", () => {
  it("offers what fits the session", () => {
    expect(labels(item({}))).toEqual([["New session"], ["Rename", "Delete"]]);
    expect(labels(item({ project: "shop", isUnread: true }))).toEqual([
      ["New session in shop", "Mark as read"],
      ["Rename", "Delete"],
    ]);
  });

  it("offers nothing while the machine is offline", () => {
    expect(labels(item({ isOffline: true }))).toEqual([]);
  });
});
