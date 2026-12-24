import { expect, test } from "bun:test";
import type { Connection } from "@mino/client";
import type { Session, SessionStatus } from "@mino/proto";

import { isDaemonIdle, isOlderDaemon } from "./daemon-update";

const session = (id: string, status: SessionStatus) => ({ id, status }) as Session;

const connectionWith = (terminals: Record<string, number>) =>
  ({
    call: async (_method: string, { session: id }: { session: string }) => Array(terminals[id] ?? 0).fill({ id }),
  }) as unknown as Connection;

test("only a daemon older than the app is replaced", () => {
  expect(isOlderDaemon("0.1.0", "0.1.1")).toBe(true);
  expect(isOlderDaemon("0.1.1-beta.1", "0.1.1-beta.2")).toBe(true);
  expect(isOlderDaemon("0.1.1-beta.2", "0.1.1")).toBe(true);
  expect(isOlderDaemon("0.1.1", "0.1.1")).toBe(false);
  expect(isOlderDaemon("0.2.0", "0.1.1")).toBe(false);
  expect(isOlderDaemon("unknown", "0.1.1")).toBe(false);
});

test("agents that work or wait for an answer keep the daemon", async () => {
  const connection = connectionWith({});
  expect(await isDaemonIdle(connection, () => [session("a", "working")])).toBe(false);
  expect(await isDaemonIdle(connection, () => [session("a", "question")])).toBe(false);
  expect(await isDaemonIdle(connection, () => [session("a", "idle"), session("b", "failed")])).toBe(true);
});

test("work left running in the background keeps the daemon", async () => {
  const background = [{ id: "b1", title: "Dev server", started_at_ms: 1 }];
  const sessions = [{ ...session("a", "idle"), background }];
  expect(await isDaemonIdle(connectionWith({}), () => sessions)).toBe(false);
});

test("an open terminal keeps the daemon", async () => {
  expect(await isDaemonIdle(connectionWith({ b: 1 }), () => [session("a", "idle"), session("b", "idle")])).toBe(false);
});

test("an agent that starts during the check keeps the daemon", async () => {
  let status: SessionStatus = "idle";
  const connection = { call: async () => ((status = "working"), []) } as unknown as Connection;
  expect(await isDaemonIdle(connection, () => [session("a", status)])).toBe(false);
});
