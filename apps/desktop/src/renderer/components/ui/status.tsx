import { cn } from "@/lib/cn";

export function Spinner({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 14 14" fill="none" aria-hidden className={cn("size-3.5 shrink-0 animate-spin", className)}>
      <circle cx="7" cy="7" r="5.25" stroke="currentColor" strokeWidth="1.75" opacity="0.22" />
      <path d="M12.25 7A5.25 5.25 0 0 0 7 1.75" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" />
    </svg>
  );
}

export type StatusTone = "working" | "question" | "failed" | "unread";

const LABELS: Record<StatusTone, string> = {
  working: "Working",
  question: "Question",
  failed: "Failed",
  unread: "Unread",
};

const MARKS: Record<Exclude<StatusTone, "working">, string> = {
  question: "rounded-full bg-warning ring-3 ring-warning/22",
  failed: "rounded-[1.5px] rotate-45 bg-destructive",
  unread: "rounded-full bg-signal",
};

export function StatusMark({ tone, className }: { tone: StatusTone; className?: string }) {
  return (
    <span
      role="img"
      aria-label={LABELS[tone]}
      className={cn("inline-flex size-3.5 shrink-0 items-center justify-center", className)}
    >
      {tone === "working" ? (
        <Spinner className="size-3 text-muted-foreground" />
      ) : (
        <span className={cn("size-1.5", MARKS[tone])} />
      )}
    </span>
  );
}
