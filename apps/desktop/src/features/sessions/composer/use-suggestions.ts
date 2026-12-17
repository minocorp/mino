import { useState, type KeyboardEvent } from "react";

import type { FileMatch, FilesRoot, SlashCommand } from "@mino/client";

import { splitPath } from "../format";

import { complete, matchCommands, triggerAt, type Writing } from "./trigger";
import { useFileMatches } from "./use-file-matches";

export type Suggestion = {
  kind: "file" | "folder" | "command";
  label: string;
  note: string;
  value: string;
};

export type Suggestions = {
  title: string;
  list: readonly Suggestion[];
  active: number;
  pick: (suggestion: Suggestion) => void;
  takeKey: (event: KeyboardEvent) => boolean;
};

type SuggestionsSource = {
  host: string;
  root: FilesRoot | null;
  commands: readonly SlashCommand[];
  writing: Writing;
  onWrite: (writing: Writing) => void;
};

const MOVES: Record<string, number> = { ArrowDown: 1, ArrowUp: -1 };

export function useSuggestions({ host, root, commands, writing, onWrite }: SuggestionsSource): Suggestions {
  const [cursor, setCursor] = useState({ query: "", index: 0 });
  const [dismissed, setDismissed] = useState<string | null>(null);
  const trigger = dismissed === writing.text ? null : triggerAt(writing);
  const files = useFileMatches(host, trigger?.kind === "file" ? root : null, trigger?.query ?? "");
  const list =
    trigger?.kind === "command" ? matchCommands(commands, trigger.query).map(suggestCommand) : files.map(suggestFile);
  const active = cursor.query === trigger?.query && cursor.index < list.length ? cursor.index : 0;

  const pick = ({ value }: Suggestion) => {
    if (trigger) {
      onWrite(complete(writing.text, trigger, value));
    }
  };

  const takeKey = ({ key }: KeyboardEvent): boolean => {
    if (!trigger || list.length === 0) {
      return false;
    }
    if (key in MOVES) {
      setCursor({ query: trigger.query, index: (active + MOVES[key] + list.length) % list.length });
      return true;
    }
    if (key === "Escape") {
      setDismissed(writing.text);
      return true;
    }
    const isTyped = writing.text.slice(trigger.start, trigger.end) === list[active].value;
    if (key === "Tab" || (key === "Enter" && !isTyped)) {
      pick(list[active]);
      return true;
    }
    return false;
  };

  return { title: trigger?.kind === "command" ? "Commands" : "Files", list, active, pick, takeKey };
}

function suggestCommand({ name, description }: SlashCommand): Suggestion {
  return { kind: "command", label: `/${name}`, note: description, value: `/${name}` };
}

function suggestFile({ path, is_folder }: FileMatch): Suggestion {
  const { folder, name } = splitPath(path);
  return { kind: is_folder ? "folder" : "file", label: name, note: folder, value: `@${path}` };
}
