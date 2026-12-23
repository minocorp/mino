import type { Session } from "@mino/proto";
import { useCallback, useEffect, useState } from "react";

import { rpc } from "@/client/bridge";
import { errorMessage } from "@/lib/errors";
import { parseDiffsInWorker } from "@/worker/client";
import type { ParsedFileDiff } from "@/worker/types";

type Diffs = { kind: "loading" } | { kind: "loaded"; files: ParsedFileDiff[] } | { kind: "failed"; message: string };

async function fetchDiffs(host: string, id: string, turn: number | null): Promise<Diffs> {
  try {
    const diffs = await (turn === null
      ? rpc(host, "sessions/uncommitted", { id })
      : rpc(host, "sessions/changes", { id, turn }));
    return { kind: "loaded", files: await parseDiffsInWorker(diffs) };
  } catch (error) {
    return { kind: "failed", message: errorMessage(error) };
  }
}

export function useDiffs(host: string, session: Session, turn: number | null) {
  const [diffs, setDiffs] = useState<Diffs>({ kind: "loading" });
  const [version, setVersion] = useState(0);

  useEffect(() => {
    let isStale = false;
    void fetchDiffs(host, session.id, turn).then((next) => {
      if (!isStale) setDiffs(next);
    });
    return () => {
      isStale = true;
    };
  }, [host, session.id, session.updated_at_ms, turn, version]);

  const reload = useCallback(() => setVersion((current) => current + 1), []);
  return { diffs, reload };
}
