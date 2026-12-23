import { useState } from "react";
import { sessionKey } from "@mino/state";

import { rpc } from "@/shared/api/bridge";
import { showError } from "@/shared/lib/toast";
import { minoStore } from "@/shared/model/store";

export function useEarlierHistory(host: string, sessionId: string) {
  const [isLoading, setIsLoading] = useState(false);

  const loadEarlier = async () => {
    const entry = minoStore.getState().hydratedSessions[sessionKey(host, sessionId)];
    const firstTurn = entry?.turns[0];
    if (isLoading || !entry?.hasEarlier || !firstTurn) return;
    setIsLoading(true);
    try {
      const history = await rpc(host, "sessions/history", { id: sessionId, before: firstTurn.id });
      minoStore.getState().applyHistory(host, sessionId, history);
    } catch (error) {
      showError(error);
    } finally {
      setIsLoading(false);
    }
  };

  return { isLoading, loadEarlier };
}
