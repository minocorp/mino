import type { StepEntry } from "@mino/client";
import { Spinner } from "@mino/ui/components/spinner";

import { durationOf } from "../format";
import { useNow } from "../use-now";

import { progressOf } from "./steps";

type LiveRowProps = {
  step: StepEntry | null;
  sinceMs: number | undefined;
};

export function LiveRow({ step, sinceMs }: LiveRowProps) {
  const now = useNow(1000);

  return (
    <p className="flex min-w-0 items-center gap-2 text-sm text-muted-foreground">
      <Spinner aria-label="Working" className="size-3.5 shrink-0" />
      <span className="truncate">{progressOf(step)}</span>
      {sinceMs !== undefined && <span className="shrink-0 tabular-nums">{durationOf(now - sinceMs)}</span>}
    </p>
  );
}
