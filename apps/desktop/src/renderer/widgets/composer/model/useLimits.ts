import type { Agent, UsageLimit } from "@mino/proto";

import { useNow } from "@/shared/lib/useNow";
import { useMino } from "@/shared/model/store";
import { currentLimits } from "../lib/usage";

const NO_LIMITS: UsageLimit[] = [];

export function useLimits(host: string, agent: Agent | undefined): { limits: UsageLimit[]; nowMs: number } {
  const known = useMino(
    (s) => s.hosts.find(({ id }) => id === host)?.status?.limits?.find((each) => each.agent === agent)?.limits ?? NO_LIMITS,
  );
  const nowMs = useNow(known.length > 0);
  return { limits: currentLimits(known, nowMs), nowMs };
}
