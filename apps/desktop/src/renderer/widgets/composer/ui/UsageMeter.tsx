import { cn } from "cn";
import type { Agent, ContextUsage } from "@mino/proto";

import { Popover, PopoverContent, PopoverTrigger } from "@mino/ui/components/popover";
import { IconButton } from "@/shared/ui/IconButton";
import { contextPercent, describeContext, describeReset, isNearFull, limitName } from "../lib/usage";
import { useLimits } from "../model/useLimits";

const RING_RADIUS = 5.5;
const RING_LENGTH = 2 * Math.PI * RING_RADIUS;

export function UsageMeter({ host, agent, context }: { host: string; agent: Agent; context: ContextUsage }) {
  const { limits, nowMs } = useLimits(host, agent);
  const percent = contextPercent(context);

  return (
    <Popover>
      <PopoverTrigger
        render={
          <IconButton label={`Context ${percent}% used`} data-testid="btn-usage">
            <Ring percent={percent} />
          </IconButton>
        }
      />
      <PopoverContent side="top" align="start" data-testid="usage-details" className="w-64 gap-3 p-3">
        <Usage name="Context" percent={percent} detail={describeContext(context)} />
        {limits.map((limit) => (
          <Usage
            key={limit.window_mins}
            name={limitName(limit)}
            percent={limit.used_percent}
            detail={limit.resets_at_ms == null ? null : describeReset(limit.resets_at_ms, nowMs)}
          />
        ))}
      </PopoverContent>
    </Popover>
  );
}

function Ring({ percent }: { percent: number }) {
  return (
    <svg
      viewBox="0 0 14 14"
      fill="none"
      strokeWidth={2}
      aria-hidden
      className={cn("size-3.5 -rotate-90", isNearFull(percent) && "text-warning")}
    >
      <circle cx={7} cy={7} r={RING_RADIUS} stroke="currentColor" opacity={0.25} />
      <circle
        cx={7}
        cy={7}
        r={RING_RADIUS}
        stroke="currentColor"
        strokeDasharray={`${(percent / 100) * RING_LENGTH} ${RING_LENGTH}`}
      />
    </svg>
  );
}

function Usage({ name, percent, detail }: { name: string; percent: number; detail: string | null }) {
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-baseline justify-between gap-2">
        <span className="font-medium">{name}</span>
        <span className="text-muted-foreground tabular-nums">{percent}%</span>
      </div>
      <div className="h-1 overflow-hidden rounded-full bg-state-selected">
        <div
          className={cn("h-full rounded-full bg-foreground", isNearFull(percent) && "bg-warning")}
          style={{ width: `${percent}%` }}
        />
      </div>
      {detail && <span className="text-xs text-muted-foreground">{detail}</span>}
    </div>
  );
}
