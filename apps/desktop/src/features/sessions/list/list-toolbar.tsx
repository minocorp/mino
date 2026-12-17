import { useEffect, useRef, type KeyboardEvent } from "react";
import { FolderPlusIcon, SearchIcon, SquarePenIcon, XIcon } from "lucide-react";

import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput } from "@mino/ui/components/input-group";
import { Kbd } from "@mino/ui/components/kbd";

import { IconButton } from "../icon-button";

import { GroupingMenu } from "./grouping-menu";

type ListToolbarProps = {
  query: string;
  onQuery: (query: string) => void;
  onNew: () => void;
  onAddProject: () => void;
};

export function ListToolbar({ query, onQuery, onNew, onAddProject }: ListToolbarProps) {
  const search = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const focusSearch = (event: globalThis.KeyboardEvent) => {
      if (event.key === "k" && (event.metaKey || event.ctrlKey)) {
        event.preventDefault();
        search.current?.select();
      }
    };
    window.addEventListener("keydown", focusSearch);
    return () => window.removeEventListener("keydown", focusSearch);
  }, []);

  const clearOnEscape = (event: KeyboardEvent) => {
    if (event.key === "Escape") {
      onQuery("");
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
          onKeyDown={clearOnEscape}
        />
        <InputGroupAddon align="inline-end">
          {query ? (
            <InputGroupButton size="icon-xs" aria-label="Clear search" onClick={() => onQuery("")}>
              <XIcon />
            </InputGroupButton>
          ) : (
            <Kbd>⌘K</Kbd>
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
