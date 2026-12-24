import type { Agent } from "@mino/proto";

import { AgentMark } from "@/entities/agent";
import { describeReset, limitName, nearestLimit } from "../lib/usage";
import { useLimits } from "../model/useLimits";

export function LimitNotice({ host, agent }: { host: string; agent: Agent | undefined }) {
  const { limits, nowMs } = useLimits(host, agent);
  const limit = nearestLimit(limits);
  if (!limit || !agent) return null;

  return (
    <div data-testid="limit-notice" className="flex h-7 items-center gap-2 px-2">
      <AgentMark agent={agent} size={14} />
      <span className="min-w-0 truncate">
        {limitName(limit)} {limit.used_percent >= 100 ? "reached" : `${limit.used_percent}% used`}
      </span>
      {limit.resets_at_ms != null && (
        <span className="ml-auto shrink-0 text-xs text-muted-foreground">
          {describeReset(limit.resets_at_ms, nowMs)}
        </span>
      )}
    </div>
  );
}
