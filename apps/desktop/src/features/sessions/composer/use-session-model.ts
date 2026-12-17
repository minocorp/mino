import type { AgentCatalog, ModelChoice } from "@mino/client";

import { useDraft, useWorkspace, type FoundSession } from "../use-workspace";
import { keyOf, type SessionRef } from "../workspace";

import { useCatalogs } from "./use-catalogs";

export type SessionModel = {
  catalogs: readonly AgentCatalog[];
  choice: ModelChoice;
  onChoose: (choice: ModelChoice) => void;
};

export function useSessionModel(target: SessionRef, { host, session }: FoundSession): SessionModel {
  const workspace = useWorkspace();
  const key = keyOf(target);
  const { choice } = useDraft(key);
  const catalogs = useCatalogs(host, session.project ?? undefined);
  const { agent, model, effort } = session;

  return {
    catalogs: catalogs.filter((catalog) => catalog.agent === agent),
    choice: choice ?? { agent, model, effort },
    onChoose: (chosen) => workspace.changeDraft(key, { choice: chosen }),
  };
}
