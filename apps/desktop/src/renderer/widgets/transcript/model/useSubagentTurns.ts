import { useEffect, useState } from "react";
import { applyTranscriptEvent, createTranscript, OutlineBuilder, type TurnOutline } from "@mino/client";
import type { TranscriptEvent } from "@mino/proto";

import { useIsConnected } from "@/entities/host";
import { bridgeSync } from "@/shared/api/bridge";

export function useSubagentTurns(host: string, session: string, id: string) {
  const isConnected = useIsConnected(host);
  const [turns, setTurns] = useState<TurnOutline[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isConnected) return;
    const transcript = createTranscript();
    const builder = new OutlineBuilder();
    let isStale = false;

    const subscription = bridgeSync().subscribeSubagent(host, { session, id }, (event) => {
      if (isStale) return;
      builder.update(transcript, applyTranscriptEvent(transcript, event as TranscriptEvent));
      setTurns(builder.allTurns());
      setError(null);
    });
    subscription.catch(() => !isStale && setError("This agent's conversation is not available."));

    return () => {
      isStale = true;
      void subscription.then((unsubscribe) => unsubscribe()).catch(() => {});
    };
  }, [isConnected, host, session, id]);

  return { turns, error };
}
