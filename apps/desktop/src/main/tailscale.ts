import { spawn } from "node:child_process";
import { once } from "node:events";

const PROGRAMS: Partial<Record<NodeJS.Platform, [string, ...string[]]>> = {
  darwin: ["/usr/bin/open", "-a", "Tailscale"],
  win32: ["C:\\Program Files\\Tailscale\\tailscale-ipn.exe"],
};

export async function openTailscale(): Promise<void> {
  const [program, ...args] = PROGRAMS[process.platform] ?? [];
  if (!program) throw new Error("Run “tailscale up” in a terminal.");
  const child = spawn(program, args, { detached: true, stdio: "ignore" });
  child.unref();
  try {
    await once(child, "spawn");
  } catch {
    throw new Error("Could not open Tailscale.");
  }
}
