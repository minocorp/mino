import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronRightIcon } from "lucide-react";

import type { FileDiff } from "@mino/client";
import { ActionMenu, copyAction } from "@mino/ui/components/action-menu";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@mino/ui/components/collapsible";
import { Diff } from "@mino/ui/components/diff";
import { languageOf } from "@mino/ui/lib/highlighter";

import type { ReviewTarget } from "../conversation/conversation";
import { LineCounts } from "../conversation/line-counts";
import { FileName } from "../file-name";

import { parseDiff } from "./parse-diff";

type ReviewFileProps = {
  file: FileDiff;
  review: ReviewTarget;
  isFirst: boolean;
};

export function ReviewFile({ file, review, isFirst }: ReviewFileProps) {
  const section = useRef<HTMLDivElement>(null);
  const [isOpen, setIsOpen] = useState(isFirst && review.path === null);
  const lines = useMemo(() => parseDiff(file.diff), [file.diff]);

  useEffect(() => {
    if (review.path === file.path) {
      setIsOpen(true);
      section.current?.scrollIntoView({ block: "start" });
    }
  }, [review, file.path]);

  return (
    <ActionMenu
      groups={[[copyAction("Copy path", file.path)]]}
      render={<Collapsible ref={section} open={isOpen} onOpenChange={setIsOpen} />}
      className="text-sm"
    >
      <CollapsibleTrigger
        title={file.path}
        className="group/file sticky top-0 z-1 flex h-9 w-full items-center gap-2 bg-background px-4 text-left outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:ring-inset"
      >
        <ChevronRightIcon className="size-3.5 shrink-0 text-muted-foreground transition-transform group-aria-expanded/file:rotate-90" />
        <FileName path={file.path} />
        <LineCounts added={file.added} removed={file.removed} />
      </CollapsibleTrigger>
      <CollapsibleContent className="select-text">
        <div className="pb-3">
          {lines.length > 0 ? (
            <Diff lines={lines} language={languageOf(file.path)} />
          ) : (
            <p className="px-4 text-muted-foreground">No text to show</p>
          )}
        </div>
      </CollapsibleContent>
    </ActionMenu>
  );
}
