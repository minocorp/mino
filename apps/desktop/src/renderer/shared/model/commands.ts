import type { ShortcutCommand } from "@/shared/config/shortcuts";

export type Command = ShortcutCommand | "rename-session" | "show-logs";

type Commands = Record<Command, () => void>;

let commands: Commands | null = null;

export function registerCommands(next: Commands): void {
  commands = next;
}

function isCommand(name: string, known: Commands): name is Command {
  return Object.hasOwn(known, name);
}

export function runCommand(name: string): void {
  if (commands && isCommand(name, commands)) commands[name]();
}
