import { useState } from "react";
import type { FileChange } from "@mino/proto";

import { Button } from "@mino/ui/components/button";
import { ContextMenu, ContextMenuContent, ContextMenuTrigger } from "@mino/ui/components/context-menu";
import { DropdownMenuItem } from "@mino/ui/components/dropdown-menu";
import { useCanViewFiles, viewFile } from "@/entities/session";
import { copyText } from "@/shared/lib/clipboard";
import { formatCount } from "@/shared/lib/format";
import { minoStore, useMino } from "@/shared/model/store";
import { FilePath } from "@/shared/ui/FilePath";
import { LineCounts } from "@/shared/ui/LineCounts";

const FOLD_ABOVE = 4;
const SHOWN_WHEN_FOLDED = 3;

export function ChangesCard({ changes, turnId }: { changes: FileChange[]; turnId: number }) {
  const [isUnfolded, setIsUnfolded] = useState(false);
  const isReviewing = useMino((s) => s.panelOpen && s.activePanelTabId === "review" && s.diffTurnFilter === turnId);
  const isFolded = changes.length > FOLD_ABOVE && !isUnfolded;
  const shown = isFolded ? changes.slice(0, SHOWN_WHEN_FOLDED) : changes;
  const added = changes.reduce((sum, change) => sum + change.added, 0);
  const removed = changes.reduce((sum, change) => sum + change.removed, 0);

  const toggleReview = () => {
    const { stopReviewing, focusDiffFile } = minoStore.getState();
    if (isReviewing) stopReviewing();
    else focusDiffFile(null, turnId);
  };

  return (
    <div className="surface p-1.5">
      <div className="flex h-7 items-center gap-2 pr-0.5 pl-2">
        <span className="font-medium">{formatCount(changes.length, "file")} changed</span>
        <LineCounts added={added} removed={removed} />
        <Button variant="secondary" size="xs" className="ml-auto" onClick={toggleReview}>
          {isReviewing ? "Hide Review" : "Review"}
        </Button>
      </div>
      <div className="mt-1 flex flex-col">
        {shown.map((change) => (
          <ChangedFile key={change.path} change={change} turnId={turnId} />
        ))}
        {isFolded && (
          <button
            type="button"
            onClick={() => setIsUnfolded(true)}
            className="row h-7 w-full px-2 text-muted-foreground"
          >
            {changes.length - SHOWN_WHEN_FOLDED} more files
          </button>
        )}
      </div>
    </div>
  );
}

function ChangedFile({ change, turnId }: { change: FileChange; turnId: number }) {
  const canView = useCanViewFiles();
  const review = () => minoStore.getState().focusDiffFile(change.path, turnId);
  const items = (
    <>
      <DropdownMenuItem onClick={review}>Review</DropdownMenuItem>
      {canView && <DropdownMenuItem onClick={() => viewFile(change.path)}>View File</DropdownMenuItem>}
      <DropdownMenuItem onClick={() => copyText(change.path)}>Copy Path</DropdownMenuItem>
    </>
  );
  return (
    <ContextMenu>
      <ContextMenuTrigger
        render={
          <button type="button" onClick={review} className="row h-7 w-full gap-2 px-2">
            <FilePath path={change.path} />
            <LineCounts added={change.added} removed={change.removed} />
          </button>
        }
      />
      <ContextMenuContent className="w-49">{items}</ContextMenuContent>
    </ContextMenu>
  );
}
