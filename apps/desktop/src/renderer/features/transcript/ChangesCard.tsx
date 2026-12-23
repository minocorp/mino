import { useState } from "react";
import type { FileChange } from "@mino/proto";

import { viewFile } from "@/actions/files";
import { FilePath } from "@/components/FilePath";
import { LineCounts } from "@/components/LineCounts";
import { Button } from "@/components/ui/button";
import { ContextMenu, MenuItem } from "@/components/ui/menu";
import { copyText } from "@/lib/clipboard";
import { formatCount } from "@/lib/format";
import { useCanViewFiles } from "@/state/activeItem";
import { minoStore, useMino } from "@/state/store";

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
      <MenuItem title="Review" onClick={review} />
      {canView && <MenuItem title="View File" onClick={() => viewFile(change.path)} />}
      <MenuItem title="Copy Path" onClick={() => copyText(change.path)} />
    </>
  );
  return (
    <ContextMenu items={items}>
      <button type="button" onClick={review} className="row h-7 w-full gap-2 px-2">
        <FilePath path={change.path} />
        <LineCounts added={change.added} removed={change.removed} />
      </button>
    </ContextMenu>
  );
}
