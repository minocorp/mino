import { useEffect, useState } from "react";
import type { Step } from "@mino/proto";

import { Spinner } from "@mino/ui/components/spinner";
import { formatElapsed } from "@/shared/lib/format";
import { describeProgress } from "../lib/stepText";

export function LiveStatus({ step, sinceMs }: { step: Step | null; sinceMs: number }) {
  const [nowMs, setNowMs] = useState(Date.now);

  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  return (
    <div className="flex items-center gap-2 text-muted-foreground">
      <Spinner className="size-3" />
      <span className="truncate shimmer">{describeProgress(step)}</span>
      <span className="shrink-0 text-xs text-muted-foreground tabular-nums">{formatElapsed(nowMs - sinceMs)}</span>
    </div>
  );
}
