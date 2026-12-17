import { useState } from "react";

import type { FileChange } from "@mino/client";
import { ActionMenu, copyAction } from "@mino/ui/components/action-menu";
import { Button } from "@mino/ui/components/button";

import { FileName } from "../file-name";
import { countOf } from "../format";

import { LineCounts } from "./line-counts";

const FOLD_OVER = 4;
const SHOWN_FOLDED = 3;

type ChangesCardProps = {
  changes: readonly FileChange[];
  isReviewing: boolean;
  onReview: (path: string | null) => void;
};

export function ChangesCard({ changes, isReviewing, onReview }: ChangesCardProps) {
  const [isListed, setIsListed] = useState(false);
  const isFolded = changes.length > FOLD_OVER && !isListed;
  const shown = isFolded ? changes.slice(0, SHOWN_FOLDED) : changes;
  const total = (kind: "added" | "removed") => changes.reduce((sum, change) => sum + change[kind], 0);

  return (
    <section aria-label="Changed files" className="rounded-lg border text-sm">
      <div className="flex h-10 items-center gap-2 pr-1.5 pl-3 text-muted-foreground">
        {countOf(changes.length, "file")} changed
        <LineCounts added={total("added")} removed={total("removed")} />
        <Button
          variant="secondary"
          size="sm"
          className="ml-auto h-7"
          aria-expanded={isReviewing}
          onClick={() => onReview(null)}
        >
          Review
        </Button>
      </div>
      <div className="flex flex-col px-1.5 pb-1.5">
        {shown.map((change) => (
          <ActionMenu
            key={change.path}
            groups={[
              [{ label: "Review", run: () => onReview(change.path) }, copyAction("Copy path", change.path)],
            ]}
            render={<button type="button" title={change.path} onClick={() => onReview(change.path)} />}
            className="flex h-7.5 items-center gap-2 rounded-md px-1.5 text-left outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring/50 data-popup-open:bg-muted"
          >
            <FileName path={change.path} />
            <LineCounts added={change.added} removed={change.removed} />
          </ActionMenu>
        ))}
        {isFolded && (
          <button
            type="button"
            onClick={() => setIsListed(true)}
            className="flex h-7.5 items-center rounded-md px-1.5 text-left text-muted-foreground outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring/50"
          >
            {changes.length - SHOWN_FOLDED} more files
          </button>
        )}
      </div>
    </section>
  );
}
