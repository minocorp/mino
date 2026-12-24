import { useState } from "react";
import type { InboxItem } from "@mino/client";
import type { TaskOutputRef } from "@mino/state";

import { rpc } from "@/shared/api/bridge";
import { errorMessage } from "@/shared/lib/errors";
import { useRefresh } from "@/shared/lib/useRefresh";

export function useTaskOutput(
  { host, session, isOffline }: InboxItem,
  { entry, subagent }: TaskOutputRef,
  { isRunning, isVisible }: { isRunning: boolean; isVisible: boolean },
) {
  const [output, setOutput] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const refresh = async () => {
    try {
      setOutput(await rpc(host, "sessions/step", { id: session.id, subagent: subagent ?? undefined, entry }));
      setError(null);
      return true;
    } catch (cause) {
      setError(errorMessage(cause));
      return false;
    }
  };
  useRefresh(refresh, { isActive: isVisible && !isOffline, isRunning });

  return { output, error };
}
