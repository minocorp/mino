import { useState } from "react";
import { GitBranchIcon } from "lucide-react";

import type { Checkout, KnownHost } from "@mino/client";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from "@mino/ui/components/command";
import { Popover, PopoverContent, PopoverTrigger } from "@mino/ui/components/popover";

import { countOf } from "../format";

import { PlaceButton } from "./place-button";
import { useBranches } from "./use-branches";

const NEW_WORKTREE = "New worktree";
const SEARCH_OVER = 7;

type BranchMenuProps = {
  host: KnownHost;
  project: string;
  current: string;
  checkout: Checkout;
  onChoose: (checkout: Checkout) => void;
};

export function BranchMenu({ host, project, current, checkout, onChoose }: BranchMenuProps) {
  const [isOpen, setIsOpen] = useState(false);
  const listed = useBranches(host.id, project);
  const branches = listed.includes(current) ? listed : [current, ...listed];
  const isWorktree = checkout.kind === "worktree";
  const chosen = checkout.kind === "branch" ? checkout.name : current;
  const working = host.sessions.filter(
    (session) =>
      session.project === project &&
      !session.worktree_branch &&
      (session.status === "working" || session.status === "question"),
  ).length;

  const choose = (next: Checkout) => {
    onChoose(next);
    setIsOpen(false);
  };

  return (
    <Popover open={isOpen} onOpenChange={setIsOpen}>
      <PopoverTrigger render={<PlaceButton icon={GitBranchIcon} label={isWorktree ? NEW_WORKTREE : chosen} />} />
      <PopoverContent align="start" aria-label="Branch" className="w-60 gap-0 p-0">
        <Command className="bg-transparent">
          {branches.length > SEARCH_OVER && <CommandInput placeholder="Search" aria-label="Search branches" />}
          <CommandList>
            <CommandEmpty>No branches found</CommandEmpty>
            {working > 0 && (
              <p className="px-3 pt-2.5 pb-1 text-xs text-muted-foreground">
                {countOf(working, "session")} {working === 1 ? "is" : "are"} working in this folder
              </p>
            )}
            <CommandGroup>
              {branches.map((branch) => (
                <CommandItem
                  key={branch}
                  value={branch}
                  disabled={working > 0 && branch !== current}
                  data-checked={!isWorktree && branch === chosen}
                  onSelect={() => choose(branch === current ? { kind: "current" } : { kind: "branch", name: branch })}
                >
                  <span className="truncate">{branch}</span>
                </CommandItem>
              ))}
            </CommandGroup>
            <CommandSeparator />
            <CommandGroup>
              <CommandItem
                value={NEW_WORKTREE}
                data-checked={isWorktree}
                onSelect={() => choose({ kind: "worktree" })}
              >
                {NEW_WORKTREE}
              </CommandItem>
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
