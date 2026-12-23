import { useEffect, useMemo, useState } from "react";
import type { InboxItem } from "@mino/client";
import type { Entry } from "@mino/proto";

import { keyOf } from "@/entities/session";
import { useMino } from "@/shared/model/store";

const NO_ENTRIES: Entry[] = [];

function countFinishedWork(entries: Entry[]): number {
  return entries.filter(
    (entry) =>
      entry.kind === "step" && (entry.action === "edit" || entry.action === "run") && entry.status !== "running",
  ).length;
}

function useWindowFocusCount(): number {
  const [count, setCount] = useState(0);
  useEffect(() => {
    const increment = () => setCount((current) => current + 1);
    window.addEventListener("focus", increment);
    return () => window.removeEventListener("focus", increment);
  }, []);
  return count;
}

export function useFilesVersion(item: InboxItem): string {
  const session = useMino((s) => s.hydratedSessions[keyOf(item)]);
  const finishedWork = useMemo(() => countFinishedWork(session?.transcript.entries ?? NO_ENTRIES), [session]);
  const focusCount = useWindowFocusCount();
  return `${item.session.updated_at_ms}:${finishedWork}:${focusCount}`;
}
