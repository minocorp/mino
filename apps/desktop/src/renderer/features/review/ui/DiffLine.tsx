import { cn } from "cn";
import { Plus } from "lucide-react";

import type { ParsedDiffLine, ParsedFileDiff, SplitDiffRow } from "@/shared/lib/render/types";
import { anchorOf, type CommentAnchor } from "../model/diffRows";

const LINE_TONES: Record<ParsedDiffLine["kind"], string> = {
  add: "bg-diff-add-bg shadow-[inset_2px_0_0_var(--success)]",
  del: "bg-diff-del-bg shadow-[inset_2px_0_0_var(--destructive)]",
  context: "",
  hunk: "",
};

const CHANGED_TONES: Record<ParsedDiffLine["kind"], string> = {
  add: "rounded-[2px] bg-diff-add-word",
  del: "rounded-[2px] bg-diff-del-word",
  context: "",
  hunk: "",
};

interface DiffLineProps {
  file: ParsedFileDiff;
  line: ParsedDiffLine;
  onComment?: (anchor: CommentAnchor) => void;
}

export function DiffLine({ file, line, onComment }: DiffLineProps) {
  const number = line.newLine ?? line.oldLine;
  const anchor = anchorOf(file, line);

  return (
    <div className={cn("group/line flex min-h-5 min-w-max font-mono text-xs/5 whitespace-pre", LINE_TONES[line.kind])}>
      <div className="relative w-11 shrink-0 pr-3 text-right text-muted-foreground tabular-nums select-none">
        <span className={cn(onComment && "group-hover/line:invisible group-has-focus-visible/line:invisible")}>
          {number}
        </span>
        {onComment && anchor && (
          <button
            type="button"
            data-testid={`comment-line-${anchor.line}`}
            aria-label={`Comment on line ${anchor.line}`}
            onClick={() => onComment(anchor)}
            className="absolute top-0.5 right-2.5 flex size-4 cursor-pointer items-center justify-center rounded-sm bg-primary text-primary-foreground opacity-0 group-hover/line:opacity-100 focus-visible:opacity-100"
          >
            <Plus className="size-3" />
          </button>
        )}
      </div>
      <div className="pr-3">
        {line.spans.map((span, index) => (
          <span key={index} style={{ color: span.color }} className={cn(span.changed && CHANGED_TONES[line.kind])}>
            {span.text}
          </span>
        ))}
      </div>
    </div>
  );
}

export function DiffLinePair({
  file,
  pair: { left, right },
  onComment,
}: {
  file: ParsedFileDiff;
  pair: SplitDiffRow;
  onComment: (anchor: CommentAnchor) => void;
}) {
  return (
    <div className="grid grid-cols-2">
      <div className={cn("no-scrollbar overflow-x-auto border-r border-border", !left && "bg-state-hover")}>
        {left && <DiffLine file={file} line={left} onComment={left.kind === "del" ? onComment : undefined} />}
      </div>
      <div className={cn("no-scrollbar overflow-x-auto", !right && "bg-state-hover")}>
        {right && <DiffLine file={file} line={right} onComment={onComment} />}
      </div>
    </div>
  );
}
