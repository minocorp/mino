import { beforeEach, expect, mock, test } from "bun:test";
import { buildInbox, type KnownHost } from "@mino/client";
import type { Session } from "@mino/proto";

const rpc = mock(async () => null as never);
globalThis.window ??= { localStorage: { getItem: () => null, setItem: () => {} }, addEventListener: () => {} } as never;
window.mino = { rpc, zoomFactor: () => 1 } as never;
const { renameSession } = await import("./sessions");
const { minoStore } = await import("@/shared/model/store");

const session: Session = {
  id: "s1",
  title: "Before",
  agent: "claude",
  model: "opus",
  status: "idle",
  is_unread: false,
  updated_at_ms: 0,
};
const host: KnownHost = {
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
  sessions: [session],
  agents: [],
};

const item = () => buildInbox(minoStore.getState().hosts, false).flatMap((section) => section.items)[0]!;

beforeEach(() => {
  rpc.mockClear();
  minoStore.getState().setHosts([host]);
});

test("shows the new name before the daemon answers", async () => {
  const saving = renameSession(item(), " After ");
  expect(item().session.title).toBe("After");
  await saving;
  expect(rpc).toHaveBeenCalledWith("local", "sessions/rename", { id: "s1", title: "After" });
});

test("brings the old name back when the daemon refuses", async () => {
  rpc.mockRejectedValueOnce(new Error("offline"));
  await renameSession(item(), "After");
  expect(item().session.title).toBe("Before");
});

test("ignores empty and unchanged names", async () => {
  await renameSession(item(), "  ");
  await renameSession(item(), "Before");
  expect(rpc).not.toHaveBeenCalled();
});
