import { GitBranchIcon, XIcon } from "lucide-react";

import type { FileDiff } from "@mino/client";

import { LineCounts } from "../conversation/line-counts";
import { countOf } from "../format";

type ChangesHeaderProps = {
  turn: number | null;
  branch: string | null;
  files: readonly FileDiff[];
  onShowAll: () => void;
};

export function ChangesHeader({ turn, branch, files, onShowAll }: ChangesHeaderProps) {
  const total = (kind: "added" | "removed") => files.reduce((sum, file) => sum + file[kind], 0);

  return (
    <div className="flex h-10 shrink-0 items-center gap-2.5 border-b px-3 text-xs text-muted-foreground">
      {turn !== null && (
        <span className="flex h-6 shrink-0 items-center gap-0.5 rounded-md bg-muted pr-0.5 pl-2 font-medium text-foreground">
          Turn {turn}
          <button
            type="button"
            aria-label="Show all changes"
            title="Show all changes"
            onClick={onShowAll}
            className="flex size-5 items-center justify-center rounded text-muted-foreground outline-none hover:bg-background hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50"
          >
            <XIcon className="size-3" />
          </button>
        </span>
      )}
      {branch && (
        <span className="flex min-w-0 items-center gap-1.5">
          <GitBranchIcon className="size-3.5 shrink-0" />
          <span className="truncate">{branch}</span>
        </span>
      )}
      {files.length > 0 && (
        <span className="ml-auto flex shrink-0 items-center gap-2 tabular-nums">
          {countOf(files.length, "file")}
          <LineCounts added={total("added")} removed={total("removed")} />
        </span>
      )}
    </div>
  );
}
