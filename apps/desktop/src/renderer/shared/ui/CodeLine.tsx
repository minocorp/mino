import { cn } from "cn";
import { Plus } from "lucide-react";

import type { CodeSpan } from "@/shared/lib/render/types";

export const CODE_LINE_HEIGHT = 20;

export function CodeLine({
  number,
  sign,
  spans,
  className,
  changedClassName,
  onComment,
}: {
  number: number | null;
  sign?: string;
  spans: CodeSpan[];
  className?: string;
  changedClassName?: string;
  onComment?: () => void;
}) {
  return (
    <div
      className={cn("group/line flex min-w-max font-mono text-xs whitespace-pre", className)}
      style={{ minHeight: CODE_LINE_HEIGHT, lineHeight: `${CODE_LINE_HEIGHT}px` }}
    >
      <div className="relative w-11 shrink-0 pr-3 text-right text-muted-foreground tabular-nums select-none">
        <span className={cn(onComment && "group-hover/line:invisible group-has-focus-visible/line:invisible")}>
          {number}
        </span>
        {onComment && (
          <button
            type="button"
            data-testid={`comment-line-${number}`}
            aria-label={`Comment on line ${number}`}
            onClick={onComment}
            className="pointer-events-none absolute inset-0 flex cursor-pointer items-center justify-end pr-2 opacity-0 group-hover/line:pointer-events-auto group-hover/line:opacity-100 focus-visible:opacity-100"
          >
            <span className="flex size-4 items-center justify-center rounded-sm bg-primary text-primary-foreground">
              <Plus className="size-3" />
            </span>
          </button>
        )}
      </div>
      {sign !== undefined && (
        <span aria-hidden className="w-4 shrink-0 text-muted-foreground select-none">
          {sign}
        </span>
      )}
      <div className="pr-3">
        {spans.map((span, index) => (
          <span key={index} style={{ color: span.color }} className={cn(span.changed && changedClassName)}>
            {span.text}
          </span>
        ))}
      </div>
    </div>
  );
}
