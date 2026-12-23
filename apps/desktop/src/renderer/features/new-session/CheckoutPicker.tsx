import { GitBranch } from "lucide-react";
import { useEffect, useState } from "react";
import type { KnownHost } from "@mino/client";
import type { Checkout } from "@mino/proto";

import { rpc } from "@/client/bridge";
import { MenuDivider } from "@/components/ui/menu";
import { Popover, PopoverItem } from "@/components/ui/popover";
import { formatCount } from "@/lib/format";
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
  return (
    <Popover
      className="w-59"
      trigger={<PlaceTrigger icon={<GitBranch />} label={labelOf(props.checkout, props.currentBranch)} />}
    >
      <CheckoutOptions {...props} />
    </Popover>
  );
}

function CheckoutOptions({ host, projectId, currentBranch, checkout, onChoose }: CheckoutPickerProps) {
  const branches = useBranches(host.id, projectId, currentBranch);
  const [query, setQuery] = useState("");

  const wanted = query.trim().toLowerCase();
  const shown = branches.filter((branch) => branch.toLowerCase().includes(wanted));
  const selected = checkout.kind === "worktree" ? null : labelOf(checkout, currentBranch);
  const busyCount = host.sessions.filter(
    ({ project, worktree_branch, status }) =>
      project === projectId && !worktree_branch && (status === "working" || status === "question"),
  ).length;

  const chooseBranch = (branch: string) =>
    onChoose(branch === currentBranch ? { kind: "current" } : { kind: "branch", name: branch });

  return (
    <>
      {branches.length > SEARCH_ABOVE && (
        <>
          <input
            type="text"
            aria-label="Search branches"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search branches…"
            className="h-7 bg-transparent px-2 outline-none"
          />
          <MenuDivider />
        </>
      )}
      {busyCount > 0 && (
        <p className="px-2 pt-1 pb-1.5 text-label text-muted-foreground">
          {formatCount(busyCount, "active session")} on this checkout
        </p>
      )}
      <div className="flex max-h-65 flex-col overflow-y-auto">
        {shown.map((branch) => (
          <PopoverItem
            key={branch}
            title={branch}
            isChecked={branch === selected}
            disabled={busyCount > 0 && branch !== currentBranch}
            onClick={() => chooseBranch(branch)}
          />
        ))}
        {shown.length === 0 && <p className="py-3 text-center text-muted-foreground">No matching branches</p>}
      </div>
      <MenuDivider />
      <PopoverItem
        title="New worktree"
        isChecked={checkout.kind === "worktree"}
        onClick={() => onChoose({ kind: "worktree" })}
      />
    </>
  );
}
