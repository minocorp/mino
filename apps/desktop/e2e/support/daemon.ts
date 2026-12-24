import { execFileSync, spawn } from "node:child_process";
import { once } from "node:events";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import net from "node:net";
import path from "node:path";
import readline from "node:readline";
import { fileURLToPath } from "node:url";
import { expect } from "@playwright/test";
import { WebSocketServer } from "ws";

import { scratchFolder } from "./app";

export const DAEMON_BIN = fileURLToPath(new URL("../../../../target/debug/mino-daemon", import.meta.url));
export const SHELL = fileURLToPath(new URL("./shell", import.meta.url));
export const BARE_SHELL = fileURLToPath(new URL("./bare-shell", import.meta.url));

export interface Daemon {
  home: string;
  socket: string;
  env: Record<string, string>;
  stop: () => void;
}

export function daemonPid(home: string): number {
  return Number(readFileSync(path.join(home, "daemon.pid"), "utf8"));
}

function stopRunning(home: string): void {
  try {
    process.kill(daemonPid(home), "SIGTERM");
  } catch {
    return;
  }
}

export async function startDaemon(shell = SHELL, overrides: Record<string, string> = {}): Promise<Daemon> {
  const home = scratchFolder("home");
  const socket = path.join(home, "mino.sock");
  const env = { MINO_HOME: home, MINO_DAEMON_BIN: DAEMON_BIN, SHELL: shell, ...overrides };
  const daemon = spawn(DAEMON_BIN, [], { env: { ...process.env, ...env }, stdio: "ignore" });
  await expect.poll(() => existsSync(socket)).toBe(true);
  const stop = () => {
    daemon.kill("SIGTERM");
    stopRunning(home);
    rmSync(home, { recursive: true, force: true });
  };
  return { home, socket, env, stop };
}

export async function exposeDaemon(daemon: Daemon, port: number): Promise<() => void> {
  const server = new WebSocketServer({ host: "127.0.0.1", port });
  server.on("connection", (client) => {
    const upstream = net.connect(daemon.socket);
    readline.createInterface({ input: upstream }).on("line", (line) => client.send(line));
    client.on("message", (data) => upstream.write(`${data.toString().trimEnd()}\n`));
    client.on("close", () => upstream.destroy());
    upstream.on("error", () => client.terminate());
    upstream.on("close", () => client.terminate());
  });
  await once(server, "listening");
  return () => {
    for (const client of server.clients) client.terminate();
    server.close();
  };
}

export function fakeTailscale(address: string): string {
  const folder = scratchFolder("tailscale");
  const status = {
    BackendState: "Running",
    Self: { ID: "n1", HostName: "laptop", UserID: 1, TailscaleIPs: [address], Online: true },
    User: { "1": { LoginName: "me@example.com" } },
  };
  writeFileSync(path.join(folder, "tailscale"), `#!/bin/sh\ncat <<'JSON'\n${JSON.stringify(status)}\nJSON\n`, {
    mode: 0o755,
  });
  return folder;
}

export function createRepository(name: string): string {
  const folder = path.join(scratchFolder("repo"), name);
  const git = (...args: string[]) => execFileSync("git", args, { cwd: folder });
  mkdirSync(folder);
  writeFileSync(path.join(folder, "README.md"), "# Shop\n");
  git("init", "--quiet", "--initial-branch=main");
  git("add", ".");
  git("-c", "user.name=e2e", "-c", "user.email=e2e@example.com", "commit", "--quiet", "--message", "start");
  return folder;
}
