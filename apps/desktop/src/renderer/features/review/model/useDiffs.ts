import { useCallback, useEffect, useState } from "react";
import type { Session } from "@mino/proto";

import { rpc } from "@/shared/api/bridge";
import { errorMessage } from "@/shared/lib/errors";
import { parseDiffsInWorker } from "@/shared/lib/render/client";
import type { ParsedFileDiff } from "@/shared/lib/render/types";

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
  const [reloadCount, setReloadCount] = useState(0);
  const reload = useCallback(() => setReloadCount((count) => count + 1), []);

  useEffect(() => {
    let isStale = false;
    void fetchDiffs(host, session.id, turn).then((next) => {
      if (!isStale) setDiffs(next);
    });
    return () => {
      isStale = true;
    };
  }, [host, session.id, session.updated_at_ms, turn, reloadCount]);

  return { diffs, reload };
}
