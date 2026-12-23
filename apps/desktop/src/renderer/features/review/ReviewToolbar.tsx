import { GitBranch, Sparkles, X } from "lucide-react";
import type { InboxItem } from "@mino/client";

import { reviewWithAnotherModel } from "@/actions/sessions";
import { LineCounts } from "@/components/LineCounts";
import { Button, IconButton } from "@/components/ui/button";
import { formatCount } from "@/lib/format";
import { minoStore, useMino } from "@/state/store";
import type { ParsedFileDiff } from "@/worker/types";

function useBranch({ host, session }: InboxItem): string | null {
  const projectBranch = useMino(
    (s) =>
      s.hosts.find((candidate) => candidate.id === host)?.projects.find((project) => project.id === session.project)
        ?.branch,
  );
  return session.worktree_branch ?? projectBranch ?? null;
}

export function ReviewToolbar({
  item,
  files,
  turn,
}: {
  item: InboxItem;
  files: ParsedFileDiff[];
  turn: number | null;
}) {
  const mode = useMino((s) => s.diffMode);
  const branch = useBranch(item);
  const otherMode = mode === "unified" ? "split" : "unified";
  const added = files.reduce((sum, file) => sum + file.added, 0);
  const removed = files.reduce((sum, file) => sum + file.removed, 0);

  return (
    <div className="flex h-9 shrink-0 items-center gap-2.5 border-b border-border pr-2 pl-3 text-label text-muted-foreground">
      {turn !== null && (
        <div className="flex h-5.5 shrink-0 items-center gap-0.5 rounded-full bg-state-selected pr-0.5 pl-2.5">
          <span className="font-medium text-foreground">Turn {turn}</span>
          <IconButton
            label="Show all uncommitted changes"
            size="xs"
            onClick={() => minoStore.getState().setDiffTurnFilter(null)}
          >
            <X />
          </IconButton>
        </div>
      )}
      {branch && (
        <div title={branch} className="flex min-w-0 items-center gap-1.5">
          <GitBranch className="size-3.5 shrink-0" />
          <span className="truncate">{branch}</span>
        </div>
      )}
      <div className="ml-auto flex shrink-0 items-center gap-2.5">
        {files.length > 0 && (
          <span className="flex items-center gap-2 tabular-nums">
            {formatCount(files.length, "file")}
            <LineCounts added={added} removed={removed} />
          </span>
        )}
        <div className="flex items-center gap-1">
          <Button
            variant="secondary"
            size="xs"
            data-testid="toggle-diff-mode"
            onClick={() => minoStore.getState().setDiffMode(otherMode)}
          >
            {otherMode === "split" ? "Split" : "Unified"}
          </Button>
          <IconButton label="Review with another model" size="sm" onClick={() => void reviewWithAnotherModel(item)}>
            <Sparkles />
          </IconButton>
        </div>
      </div>
    </div>
  );
}
