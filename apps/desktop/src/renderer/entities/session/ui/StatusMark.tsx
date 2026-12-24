import { CircleAlert, MessageCircleQuestion, SquareTerminal } from "lucide-react";

import { Spinner } from "@mino/ui/components/spinner";

export type StatusTone = "working" | "question" | "failed" | "unread" | "background";

const LABELS: Record<StatusTone, string> = {
  working: "Working",
  question: "Question",
  failed: "Failed",
  unread: "Unread",
  background: "Running in background",
};

const MARKS = {
  question: <MessageCircleQuestion className="size-3.5 text-warning" />,
  failed: <CircleAlert className="size-3.5 text-destructive" />,
  unread: <span className="size-2 rounded-full bg-signal" />,
  background: <SquareTerminal className="size-3.5 text-muted-foreground" />,
};

export function StatusMark({ tone }: { tone: StatusTone }) {
  return (
    <span role="img" aria-label={LABELS[tone]} className="inline-flex size-3.5 shrink-0 items-center justify-center">
      {tone === "working" ? (
        <Spinner role="presentation" aria-label={undefined} className="size-3.5 text-muted-foreground" />
      ) : (
        MARKS[tone]
      )}
    </span>
  );
}
