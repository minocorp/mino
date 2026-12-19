import { useEffect, useState } from "react";

import { isUnknownMethod, type FileDiff, type Transcript } from "@mino/client";

import { messageOf } from "../format";
import { useWorkspace } from "../use-workspace";
import type { SessionRef } from "../workspace";

export type LoadedChanges = {
  turn: number | null;
  files: readonly FileDiff[];
  failure: string | null;
};

type ChangesQuery = {
  target: SessionRef;
  hostName: string;
  turn: number | null;
  isActive: boolean;
  transcript: Transcript | null;
};

export function useChanges({ target, hostName, turn, isActive, transcript }: ChangesQuery): LoadedChanges | null {
  const { hosts } = useWorkspace();
  const [loaded, setLoaded] = useState<LoadedChanges | null>(null);
  const [focuses, setFocuses] = useState(0);
  const version = versionOf(transcript);

  useEffect(() => {
    const refresh = () => setFocuses((count) => count + 1);
    window.addEventListener("focus", refresh);
    return () => window.removeEventListener("focus", refresh);
  }, []);

  useEffect(() => {
    if (!isActive) {
      return;
    }
    let isCurrent = true;
    const link = hosts.link(target.host);
    const loading = turn === null ? link.uncommitted(target.id) : link.changes(target.id, turn);
    loading.then(
      (files) => isCurrent && setLoaded({ turn, files, failure: null }),
      (error: unknown) => isCurrent && setLoaded({ turn, files: [], failure: failureOf(error, hostName) }),
    );
    return () => {
      isCurrent = false;
    };
  }, [hosts, target.host, target.id, turn, isActive, version, focuses, hostName]);

  return loaded?.turn === turn ? loaded : null;
}

function versionOf(transcript: Transcript | null): string {
  const last = transcript?.turns.at(-1);
  if (!transcript || !last) {
    return "";
  }
  const changes = (last.changes ?? []).map(({ path, added, removed }) => `${path}+${added}-${removed}`).join();
  return `${transcript.turns.length}:${last.id}:${last.end?.at_ms ?? ""}:${changes}`;
}

function failureOf(error: unknown, hostName: string): string {
  return isUnknownMethod(error) ? `Update mino on ${hostName} to see these changes.` : messageOf(error);
}
