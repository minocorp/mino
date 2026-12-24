import type { Step } from "@mino/proto";

import { Spinner } from "@mino/ui/components/spinner";
import { formatElapsed } from "@/shared/lib/format";
import { useNow } from "@/shared/lib/useNow";
import { describeProgress } from "../lib/stepText";

export function LiveStatus({ step, sinceMs }: { step: Step | null; sinceMs: number }) {
  const nowMs = useNow(true);

  return (
    <div className="flex h-6 w-fit max-w-full items-center gap-2 text-foreground">
      <Spinner className="size-3.5 shrink-0" />
      <span className="truncate">{describeProgress(step)}</span>
      <span className="shrink-0 text-xs text-muted-foreground tabular-nums">{formatElapsed(nowMs - sinceMs)}</span>
    </div>
  );
}
