import type { Editor } from "@tiptap/react";
import { FileText, Folder } from "lucide-react";
import { useEffect, useId, useRef } from "react";

import type { Suggestion } from "../lib/suggestions";

export function SuggestionList({
  editor,
  items,
  index,
  onHover,
  onPick,
}: {
  editor: Editor;
  items: Suggestion[];
  index: number;
  onHover: (index: number) => void;
  onPick: (item: Suggestion) => void;
}) {
  const listId = useId();
  const listRef = useRef<HTMLDivElement>(null);
  const isOpen = items.length > 0;

  useEffect(() => {
    listRef.current?.children[index]?.scrollIntoView({ block: "nearest" });
  }, [index]);

  useEffect(() => {
    if (!isOpen) return;
    const field = editor.view.dom;
    field.setAttribute("aria-controls", listId);
    field.setAttribute("aria-activedescendant", `${listId}-${index}`);
    return () => {
      field.removeAttribute("aria-controls");
      field.removeAttribute("aria-activedescendant");
    };
  }, [editor, listId, index, isOpen]);

  if (!isOpen) return null;
  return (
    <div
      ref={listRef}
      id={listId}
      role="listbox"
      aria-label="Suggestions"
      className="absolute inset-x-0 bottom-full z-40 mb-2 max-h-[min(--spacing(58),40dvh)] overflow-y-auto rounded-lg bg-popover p-1 text-popover-foreground shadow-md ring-1 ring-foreground/10"
    >
      {items.map((item, position) => (
        <button
          key={item.id}
          type="button"
          role="option"
          id={`${listId}-${position}`}
          aria-selected={position === index}
          data-selected={position === index}
          onMouseDown={(event) => event.preventDefault()}
          onMouseEnter={() => onHover(position)}
          onClick={() => onPick(item)}
          className="row h-7 w-full gap-2 px-2"
        >
          {item.kind === "folder" && <Folder className="size-3.5 shrink-0 text-muted-foreground" />}
          {item.kind === "file" && <FileText className="size-3.5 shrink-0 text-muted-foreground" />}
          <span className="shrink-0">{item.label}</span>
          <span className="truncate text-xs text-muted-foreground">{item.note}</span>
        </button>
      ))}
    </div>
  );
}
