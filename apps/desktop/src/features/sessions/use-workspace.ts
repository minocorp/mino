import { createContext, useContext, useEffect, useMemo, useSyncExternalStore } from "react";

import type { KnownHost, Project, Session, Store, Transcript } from "@mino/client";

import type { ComposerDraft, SessionRef, Workspace } from "./workspace";

export const WorkspaceContext = createContext<Workspace | null>(null);

export type FoundSession = {
  host: KnownHost;
  session: Session;
  project: Project | null;
};

export function useWorkspace(): Workspace {
  const workspace = useContext(WorkspaceContext);
  if (!workspace) {
    throw new Error("sessions need a SessionsProvider");
  }
  return workspace;
}

export function useStore<T>(store: Store<T>): T {
  return useSyncExternalStore(store.subscribe, store.get);
}

export function useKnownHosts(): readonly KnownHost[] {
  return useStore(useWorkspace().hosts.all);
}

export function useDraft(key: string): ComposerDraft {
  const workspace = useWorkspace();
  useStore(workspace.drafts);
  return workspace.draft(key);
}

export function useSession({ host: hostId, id }: SessionRef): FoundSession | null {
  const hosts = useKnownHosts();
  return useMemo(() => {
    const host = hosts.find((known) => known.id === hostId);
    const session = host?.sessions.find((known) => known.id === id);
    if (!host || !session) {
      return null;
    }
    const project = host.projects.find((known) => known.id === session.project) ?? null;
    return { host, session, project };
  }, [hosts, hostId, id]);
}

export function useTranscript({ host, id }: SessionRef): Transcript | null {
  const { hosts } = useWorkspace();
  useEffect(() => hosts.watchTranscript(host, id), [hosts, host, id]);
  return useStore(hosts.transcript(host, id));
}
