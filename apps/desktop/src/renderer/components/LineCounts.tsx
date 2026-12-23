import { cn } from "@/lib/cn";

const MINUS = "\u2212";

export function LineCounts({ added, removed, className }: { added: number; removed: number; className?: string }) {
  if (added === 0 && removed === 0) return null;
  return (
    <span className={cn("inline-flex shrink-0 items-center gap-1.5 font-mono text-label", className)}>
      {added > 0 && <span className="text-success">+{added}</span>}
      {removed > 0 && (
        <span className="text-destructive">
          {MINUS}
          {removed}
        </span>
      )}
    </span>
  );
}
