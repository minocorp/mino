import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import type { Status, TailscaleState } from "@mino/proto";

import { HostManager, LOCAL_HOST_ID } from "./host-manager";

const SETTLE_MS = 100;
const DAEMON_SUBSCRIPTION = 1;

let home: string;
let previousHome: string | undefined;
let manager: HostManager | undefined;
let server: net.Server | undefined;
let sockets: net.Socket[] = [];

beforeEach(async () => {
  home = await mkdtemp(path.join(os.tmpdir(), "mino-"));
  previousHome = process.env.MINO_HOME;
  process.env.MINO_HOME = home;
});

afterEach(async () => {
  manager?.dispose();
  server?.close();
  if (previousHome === undefined) delete process.env.MINO_HOME;
  else process.env.MINO_HOME = previousHome;
  await rm(home, { recursive: true, force: true });
});

function status(state: TailscaleState): Status {
  return {
    version: "0.1.3",
    pid: 1,
    started_at_secs: 0,
    clients: 1,
    tailscale: { state, owners: [], addresses: [] },
    is_isolated: true,
  };
}

const serving = {
  jsonrpc: "2.0",
  method: "event",
  params: { subscription: DAEMON_SUBSCRIPTION, value: status("serving") },
};

function answer(method: string, topic: unknown): unknown {
  if (method === "initialize") return { daemon: { name: "mino-daemon", version: "0.1.3" }, revision: 1 };
  if (method !== "subscribe") return [];
  if (topic === "daemon") return { subscription: DAEMON_SUBSCRIPTION, value: status("off") };
  if (topic === "settings") return { subscription: 4, value: { keep_awake: false, start_at_login: false } };
  return { subscription: topic === "projects" ? 2 : 3, value: [] };
}

const localStatus = () => manager?.snapshot().find(({ id }) => id === LOCAL_HOST_ID)?.status;

async function connectTo(respond: (topic: unknown, reply: string, send: (text: string) => void) => void) {
  sockets = [];
  server = net.createServer((socket) => {
    sockets.push(socket);
    let buffer = "";
    socket.on("data", (chunk) => {
      buffer += chunk.toString();
      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";
      for (const line of lines) {
        const { id, method, params } = JSON.parse(line);
        const reply = `${JSON.stringify({ jsonrpc: "2.0", id, result: answer(method, params?.topic) })}\n`;
        respond(params?.topic, reply, (text) => socket.write(text));
      }
    });
  });
  manager = new HostManager(home, { version: "0.1.3", isPackaged: false });
  await new Promise<void>((resolve) => server?.listen(manager?.paths.socketPath, resolve));
  await manager.start();
  await Bun.sleep(SETTLE_MS);
  return localStatus()?.tailscale.state;
}

test("a status change while other subscriptions are pending is kept", async () => {
  const state = await connectTo((topic, reply, send) => {
    if (topic === "daemon") {
      send(reply);
      setTimeout(() => send(`${JSON.stringify(serving)}\n`), 10);
    } else if (topic === "sessions") {
      setTimeout(() => send(reply), 40);
    } else {
      send(reply);
    }
  });
  expect(state).toBe("serving");
});

test("a status change that arrives together with the first status is kept", async () => {
  const state = await connectTo((topic, reply, send) =>
    send(topic === "daemon" ? `${reply}${JSON.stringify(serving)}\n` : reply),
  );
  expect(state).toBe("serving");
});

test("a lost connection leaves no status behind", async () => {
  await connectTo((_topic, reply, send) => send(reply));
  expect(localStatus()?.tailscale.state).toBe("off");
  for (const socket of sockets) socket.destroy();
  await Bun.sleep(SETTLE_MS);
  expect(localStatus()).toBeNull();
});
