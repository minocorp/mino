import { GitBranch } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { KnownHost } from "@mino/client";
import type { Checkout } from "@mino/proto";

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
import { rpc } from "@/shared/api/bridge";
import { formatCount } from "@/shared/lib/format";
import { PlaceTrigger } from "./PlaceTrigger";

const SEARCH_ABOVE = 7;

interface CheckoutPickerProps {
  host: KnownHost;
  projectId: string;
  currentBranch: string;
  checkout: Checkout;
  onChoose: (checkout: Checkout) => void;
}

function useBranches(host: string, projectId: string, current: string): string[] {
  const [listed, setListed] = useState<string[]>([]);

  useEffect(() => {
    let isStale = false;
    rpc(host, "projects/branches", { id: projectId })
      .then((branches) => !isStale && setListed(branches))
      .catch(() => !isStale && setListed([]));
    return () => {
      isStale = true;
    };
  }, [host, projectId]);

  return listed.includes(current) ? listed : [current, ...listed];
}

function labelOf(checkout: Checkout, currentBranch: string): string {
  switch (checkout.kind) {
    case "current":
      return currentBranch;
    case "branch":
      return checkout.name;
    case "worktree":
      return "New worktree";
  }
}

export function CheckoutPicker(props: CheckoutPickerProps) {
  const popupRef = useRef<HTMLDivElement>(null);
  const [isOpen, setIsOpen] = useState(false);
  const { checkout, currentBranch, onChoose } = props;

  const choose = (next: Checkout) => {
    setIsOpen(false);
    onChoose(next);
  };

  return (
    <Popover open={isOpen} onOpenChange={setIsOpen}>
      <PopoverTrigger render={<PlaceTrigger icon={<GitBranch />} label={labelOf(checkout, currentBranch)} />} />
      <PopoverContent
        ref={popupRef}
        align="start"
        className="w-59 p-0"
        initialFocus={() => popupRef.current?.querySelector<HTMLElement>("input, [cmdk-root]") ?? true}
      >
        <CheckoutOptions {...props} onChoose={choose} />
      </PopoverContent>
    </Popover>
  );
}

function CheckoutOptions({ host, projectId, currentBranch, checkout, onChoose }: CheckoutPickerProps) {
  const branches = useBranches(host.id, projectId, currentBranch);
  const selected = checkout.kind === "worktree" ? null : labelOf(checkout, currentBranch);
  const busyCount = host.sessions.filter(
    ({ project, worktree_branch, status }) =>
      project === projectId && !worktree_branch && (status === "working" || status === "question"),
  ).length;

  const chooseBranch = (branch: string) =>
    onChoose(branch === currentBranch ? { kind: "current" } : { kind: "branch", name: branch });

  return (
    <Command label="Checkout" defaultValue={selected ?? undefined}>
      {branches.length > SEARCH_ABOVE && <CommandInput aria-label="Search branches" placeholder="Search branches…" />}
      <CommandList>
        <CommandEmpty>No matching branches</CommandEmpty>
        <CommandGroup heading={busyCount > 0 && `${formatCount(busyCount, "active session")} on this checkout`}>
          {branches.map((branch) => (
            <CommandItem
              key={branch}
              value={branch}
              data-checked={branch === selected}
              disabled={busyCount > 0 && branch !== currentBranch}
              onSelect={() => chooseBranch(branch)}
            >
              <span className="truncate">{branch}</span>
            </CommandItem>
          ))}
        </CommandGroup>
        <CommandSeparator alwaysRender />
        <CommandGroup forceMount>
          <CommandItem
            forceMount
            value="New worktree"
            data-checked={checkout.kind === "worktree"}
            onSelect={() => onChoose({ kind: "worktree" })}
          >
            New worktree
          </CommandItem>
        </CommandGroup>
      </CommandList>
    </Command>
  );
}
