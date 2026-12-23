import type { Editor, EditorEvents } from "@tiptap/react";
import { useEffect, useMemo, useState } from "react";

import { rpc } from "@/shared/api/bridge";
import { fileName } from "@/shared/lib/path";
import {
  type AgentCommand,
  findTrigger,
  suggestCommands,
  suggestFiles,
  type Suggestion,
  type Trigger,
} from "../lib/suggestions";
import type { ComposerTarget } from "./target";

const SEARCH_DELAY_MS = 80;
const NO_SUGGESTIONS: Suggestion[] = [];

function searchRootOf(target: ComposerTarget) {
  if (target.kind === "session") {
    return target.session.project ? ({ kind: "session", id: target.session.id } as const) : null;
  }
  return target.projectId ? ({ kind: "project", id: target.projectId } as const) : null;
}

function useFileSuggestions(target: ComposerTarget, query: string | null): Suggestion[] {
  const { host } = target;
  const root = searchRootOf(target);
  const [found, setFound] = useState(NO_SUGGESTIONS);

  useEffect(() => {
    if (query === null || !root) {
      setFound(NO_SUGGESTIONS);
      return;
    }
    let isStale = false;
    const timer = setTimeout(() => {
      rpc(host, "files/search", { root, query })
        .then((matches) => !isStale && setFound(suggestFiles(matches)))
        .catch(() => !isStale && setFound(NO_SUGGESTIONS));
    }, SEARCH_DELAY_MS);
    return () => {
      isStale = true;
      clearTimeout(timer);
    };
  }, [host, root?.kind, root?.id, query]);

  return found;
}

export function useSuggestions(editor: Editor, target: ComposerTarget, commands: AgentCommand[]) {
  const [trigger, setTrigger] = useState<Trigger | null>(null);
  const [index, setIndex] = useState(0);

  useEffect(() => {
    const readTrigger = ({ transaction }: EditorEvents["transaction"]) => {
      if (!transaction.docChanged && !transaction.selectionSet) return;
      const { doc, selection } = editor.state;
      setTrigger(findTrigger(doc.textBetween(0, selection.from, "\n")));
      setIndex(0);
    };
    editor.on("transaction", readTrigger);
    return () => void editor.off("transaction", readTrigger);
  }, [editor]);

  const files = useFileSuggestions(target, trigger?.kind === "file" ? trigger.query : null);
  const items = useMemo(() => {
    if (!trigger) return NO_SUGGESTIONS;
    return trigger.kind === "file" ? files : suggestCommands(commands, trigger.query);
  }, [trigger, files, commands]);

  const pick = ({ kind, value }: Suggestion) => {
    if (!trigger) return;
    const cursor = editor.state.selection.from;
    const typed = { from: cursor - trigger.query.length - 1, to: cursor };
    const mention = [
      { type: "mention", attrs: { id: value, label: fileName(value) } },
      { type: "text", text: " " },
    ];
    editor
      .chain()
      .focus()
      .deleteRange(typed)
      .insertContent(kind === "command" ? `/${value} ` : mention)
      .run();
    setTrigger(null);
  };

  const handleKey = (key: string): boolean => {
    if (items.length === 0) return false;
    switch (key) {
      case "ArrowDown":
        setIndex((index + 1) % items.length);
        return true;
      case "ArrowUp":
        setIndex((index - 1 + items.length) % items.length);
        return true;
      case "Tab":
      case "Enter":
        pick(items[index] ?? items[0]);
        return true;
      case "Escape":
        setTrigger(null);
        return true;
      default:
        return false;
    }
  };

  return { items, index, setIndex, pick, handleKey };
}
