import { spawn } from "node:child_process";
import { once } from "node:events";
import { shell } from "electron";

const EDITOR_COMMANDS = new Map([
  ["cursor", "cursor"],
  ["vscode", "code"],
  ["zed", "zed"],
]);

export async function openInEditor(editor: string, target: string): Promise<void> {
  if (editor === "finder") {
    shell.showItemInFolder(target);
    return;
  }
  const command = EDITOR_COMMANDS.get(editor);
  if (!command) throw new Error(`Unknown editor “${editor}”`);
  const child = spawn(command, [target], {
    detached: true,
    stdio: "ignore",
    shell: process.platform === "win32",
  });
  child.unref();
  try {
    await once(child, "spawn");
  } catch {
    throw new Error(`Could not run “${command}”. Install its command line tool first.`);
  }
}
