import { cn } from "cn";

import { Spinner } from "@mino/ui/components/spinner";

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

export function StatusMark({ tone }: { tone: StatusTone }) {
  return (
    <span role="img" aria-label={LABELS[tone]} className="inline-flex size-3.5 shrink-0 items-center justify-center">
      {tone === "working" ? (
        <Spinner role="presentation" aria-label={undefined} className="size-3 text-muted-foreground" />
      ) : (
        <span className={cn("size-1.5", MARKS[tone])} />
      )}
    </span>
  );
}
