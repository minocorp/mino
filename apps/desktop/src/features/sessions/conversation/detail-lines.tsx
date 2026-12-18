import { useMemo, useRef } from "react";

import { offsetsOf, useVisibleRange } from "@mino/ui/hooks/use-visible-range";
import { cn } from "@mino/ui/lib/utils";

const WINDOWED_LINES = 400;
const LINE_PX = 20;

type DetailLinesProps = {
  lines: readonly string[];
};

export function DetailLines({ lines }: DetailLinesProps) {
  const content = useRef<HTMLDivElement>(null);
  const isWindowed = lines.length > WINDOWED_LINES;
  const offsets = useMemo(() => offsetsOf(isWindowed ? lines.map(() => LINE_PX) : []), [lines, isWindowed]);
  const { start, end } = useVisibleRange(content, offsets);
  const shown = isWindowed ? lines.slice(start, end) : lines;
  const total = offsets[offsets.length - 1];

  return (
    <pre
      tabIndex={0}
      className="scrollbar-thin mt-2 mb-0.5 max-h-80 overflow-auto rounded-lg border bg-card px-3 py-2 font-mono text-xs leading-relaxed outline-none select-text focus-visible:ring-2 focus-visible:ring-ring/50"
    >
      <div
        ref={content}
        className="min-w-max"
        style={isWindowed ? { paddingTop: offsets[start], paddingBottom: total - offsets[end] } : undefined}
      >
        {shown.map((line, index) => (
          <div key={start + index} className={cn(isWindowed ? "h-5 leading-5" : "min-h-lh", toneOf(line))}>
            {line}
          </div>
        ))}
      </div>
    </pre>
  );
}

function toneOf(line: string): string {
  switch (line[0]) {
    case "+":
      return "text-success";
    case "-":
      return "text-destructive";
    case "$":
      return "text-foreground";
    default:
      return "text-muted-foreground";
  }
}
