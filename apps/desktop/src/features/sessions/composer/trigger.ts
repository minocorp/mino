import type { SlashCommand } from "@mino/client";

export type Trigger = {
  kind: "file" | "command";
  query: string;
  start: number;
  end: number;
};

export type Writing = {
  text: string;
  caret: number;
};

const MENTION = /(?:^|\s)@([^\s@]*)$/;
const COMMAND = /^\/(\S*)$/;

export function triggerAt({ text, caret }: Writing): Trigger | null {
  const before = text.slice(0, caret);
  const command = COMMAND.exec(before);
  if (command) {
    return { kind: "command", query: command[1], start: 0, end: caret };
  }
  const mention = MENTION.exec(before);
  if (mention) {
    return { kind: "file", query: mention[1], start: caret - mention[1].length - 1, end: caret };
  }
  return null;
}

export function complete(text: string, { start, end }: Trigger, value: string): Writing {
  const rest = text.slice(end);
  const written = `${text.slice(0, start)}${value}${/^\s/.test(rest) ? "" : " "}`;
  return { text: written + rest, caret: written.length };
}

export function beginMention({ text, caret }: Writing): Writing {
  const before = text.slice(0, caret);
  const written = `${before}${/\S$/.test(before) ? " " : ""}@`;
  return { text: written + text.slice(caret), caret: written.length };
}

export function beginCommand({ text }: Writing): Writing {
  return { text: text ? `/ ${text}` : "/", caret: 1 };
}

export function matchCommands(commands: readonly SlashCommand[], query: string): SlashCommand[] {
  const words = query.toLowerCase();
  const found = commands.filter(({ name }) => name.toLowerCase().includes(words));
  const starts = ({ name }: SlashCommand) => Number(name.toLowerCase().startsWith(words));
  return found.sort((left, right) => starts(right) - starts(left));
}
