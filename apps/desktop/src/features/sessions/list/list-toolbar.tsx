import { useRef, type KeyboardEvent } from "react";
import { FolderPlusIcon, SearchIcon, SquarePenIcon, XIcon } from "lucide-react";

import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput } from "@mino/ui/components/input-group";
import { Kbd } from "@mino/ui/components/kbd";
import { useSidebar } from "@mino/ui/components/sidebar";
import { useHotkey } from "@mino/ui/hooks/use-hotkey";
import { hotkeyLabel } from "@mino/ui/lib/hotkey";

import { IconButton } from "../icon-button";
import { isComposing } from "../is-composing";

import { GroupingMenu } from "./grouping-menu";

export type SearchMove = "up" | "down" | "open";

const MOVES: Readonly<Record<string, SearchMove>> = { ArrowUp: "up", ArrowDown: "down", Enter: "open" };

type ListToolbarProps = {
  query: string;
  onQuery: (query: string) => void;
  onMove: (move: SearchMove) => void;
  onNew: () => void;
  onAddProject: () => void;
};

export function ListToolbar({ query, onQuery, onMove, onNew, onAddProject }: ListToolbarProps) {
  const search = useRef<HTMLInputElement>(null);
  const { open, setOpen } = useSidebar();

  useHotkey("k", () => {
    if (!open) {
      setOpen(true);
    }
    requestAnimationFrame(() => search.current?.select());
  });

  const takeKey = (event: KeyboardEvent) => {
    const move = MOVES[event.key];
    if (event.key === "Escape") {
      onQuery("");
    } else if (move && query && !isComposing(event)) {
      event.preventDefault();
      onMove(move);
    }
  };

  return (
    <div className="flex shrink-0 items-center gap-0.5 pt-1 pb-2">
      <InputGroup className="mr-1 h-8 flex-1">
        <InputGroupAddon>
          <SearchIcon />
        </InputGroupAddon>
        <InputGroupInput
          ref={search}
          aria-label="Search"
          placeholder="Search"
          value={query}
          onChange={(event) => onQuery(event.target.value)}
          onKeyDown={takeKey}
        />
        <InputGroupAddon align="inline-end">
          {query ? (
            <InputGroupButton size="icon-xs" aria-label="Clear search" onClick={() => onQuery("")}>
              <XIcon />
            </InputGroupButton>
          ) : (
            <Kbd>{hotkeyLabel("k")}</Kbd>
          )}
        </InputGroupAddon>
      </InputGroup>
      <GroupingMenu />
      <IconButton label="Add project" onClick={onAddProject}>
        <FolderPlusIcon />
      </IconButton>
      <IconButton label="New session" className="text-foreground" onClick={onNew}>
        <SquarePenIcon />
      </IconButton>
    </div>
  );
}
