import { cn } from "cn";

import type { ParsedDiffLine, ParsedFileDiff, SplitDiffRow } from "@/shared/lib/render/types";
import { CodeLine } from "@/shared/ui/CodeLine";
import { anchorOf, type CommentAnchor } from "../model/diffRows";

const LINE_TONES: Record<ParsedDiffLine["kind"], string> = {
  add: "bg-diff-add-bg shadow-[inset_2px_0_0_var(--success)]",
  del: "bg-diff-del-bg shadow-[inset_2px_0_0_var(--destructive)]",
  context: "",
  hunk: "",
};

const SIGNS: Record<ParsedDiffLine["kind"], string> = { add: "+", del: "−", context: "", hunk: "" };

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
  const anchor = anchorOf(file, line);
  return (
    <CodeLine
      number={line.newLine ?? line.oldLine}
      sign={SIGNS[line.kind]}
      spans={line.spans}
      className={LINE_TONES[line.kind]}
      changedClassName={CHANGED_TONES[line.kind]}
      onComment={onComment && anchor ? () => onComment(anchor) : undefined}
    />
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
