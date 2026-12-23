import { cn } from "cn";
import { Plus } from "lucide-react";

import type { CodeSpan } from "@/shared/lib/render/types";

export function CodeLine({
  number,
  spans,
  className,
  changedClassName,
  onComment,
}: {
  number: number | null;
  spans: CodeSpan[];
  className?: string;
  changedClassName?: string;
  onComment?: () => void;
}) {
  return (
    <div className={cn("group/line flex min-h-5 min-w-max font-mono text-xs/5 whitespace-pre", className)}>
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
            className="absolute top-0.5 right-2.5 flex size-4 cursor-pointer items-center justify-center rounded-sm bg-primary text-primary-foreground opacity-0 group-hover/line:opacity-100 focus-visible:opacity-100"
          >
            <Plus className="size-3" />
          </button>
        )}
      </div>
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
