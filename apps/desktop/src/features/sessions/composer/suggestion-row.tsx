import { useEffect, useRef } from "react";
import { FileIcon, FolderIcon } from "lucide-react";

import { cn } from "@mino/ui/lib/utils";

import type { Suggestion } from "./use-suggestions";

type SuggestionRowProps = {
  id: string;
  suggestion: Suggestion;
  isActive: boolean;
  onPick: () => void;
};

export function SuggestionRow({ id, suggestion: { kind, label, note }, isActive, onPick }: SuggestionRowProps) {
  const row = useRef<HTMLDivElement>(null);
  const Icon = kind === "folder" ? FolderIcon : FileIcon;

  useEffect(() => {
    if (isActive) {
      row.current?.scrollIntoView({ block: "nearest" });
    }
  }, [isActive]);

  return (
    <div
      ref={row}
      id={id}
      role="option"
      aria-selected={isActive}
      onMouseDown={(event) => event.preventDefault()}
      onClick={onPick}
      className={cn(
        "flex h-8 shrink-0 cursor-default items-center gap-2 rounded-md px-2 text-sm hover:bg-accent/60",
        isActive && "bg-accent",
      )}
    >
      {kind !== "command" && <Icon className="size-4 shrink-0 text-muted-foreground" />}
      <span className="max-w-full shrink-0 truncate">{label}</span>
      <span className="min-w-0 truncate text-muted-foreground">{note}</span>
    </div>
  );
}
