import type { Step } from "@mino/proto";

import { Spinner } from "@/components/ui/status";
import { formatElapsed } from "@/lib/format";
import { describeProgress } from "./stepText";
import { useNow } from "./useNow";

export function LiveStatus({ step, sinceMs }: { step: Step | null; sinceMs: number }) {
  const nowMs = useNow(true);

  return (
    <div className="flex items-center gap-2 text-muted-foreground">
      <Spinner className="size-3" />
      <span className="truncate shimmer">{describeProgress(step)}</span>
      <span className="shrink-0 text-label text-muted-foreground tabular-nums">{formatElapsed(nowMs - sinceMs)}</span>
    </div>
  );
}
