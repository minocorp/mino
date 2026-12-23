import type { AgentCatalog } from "@mino/proto";

import { fileFolder, fileName } from "@/shared/lib/path";

const MAX_SUGGESTIONS = 10;

export type AgentCommand = AgentCatalog["commands"][number];

export interface Trigger {
  kind: "file" | "command";
  query: string;
}

export interface Suggestion {
  id: string;
  kind: "file" | "folder" | "command";
  label: string;
  note: string;
  value: string;
}

export function findTrigger(textBeforeCursor: string): Trigger | null {
  const command = /^\/(\S*)$/.exec(textBeforeCursor);
  if (command) return { kind: "command", query: command[1] };
  const file = /(?:^|\s)@([^\s@]*)$/.exec(textBeforeCursor);
  return file && { kind: "file", query: file[1] };
}

export function suggestCommands(commands: AgentCommand[], query: string): Suggestion[] {
  const wanted = query.toLowerCase();
  const rank = ({ name }: AgentCommand) => name.toLowerCase().indexOf(wanted);
  return commands
    .filter((command) => rank(command) >= 0)
    .sort((a, b) => Number(rank(a) > 0) - Number(rank(b) > 0))
    .slice(0, MAX_SUGGESTIONS)
    .map(({ name, description }) => ({
      id: `command:${name}`,
      kind: "command",
      label: `/${name}`,
      note: description,
      value: name,
    }));
}

export function suggestFiles(matches: Array<{ path: string; is_folder: boolean }>): Suggestion[] {
  return matches.slice(0, MAX_SUGGESTIONS).map(({ path, is_folder }) => ({
    id: `file:${path}`,
    kind: is_folder ? "folder" : "file",
    label: fileName(path),
    note: fileFolder(path),
    value: path,
  }));
}
