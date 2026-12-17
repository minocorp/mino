import { cn } from "@mino/ui/lib/utils";

type DetailLinesProps = {
  lines: readonly string[];
};

export function DetailLines({ lines }: DetailLinesProps) {
  return (
    <pre
      tabIndex={0}
      className="scrollbar-thin mt-2 mb-0.5 max-h-80 overflow-auto rounded-lg border bg-card px-3 py-2 font-mono text-xs leading-relaxed outline-none select-text focus-visible:ring-2 focus-visible:ring-ring/50"
    >
      {lines.map((line, index) => (
        <div key={index} className={cn("min-h-lh", toneOf(line))}>
          {line}
        </div>
      ))}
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
