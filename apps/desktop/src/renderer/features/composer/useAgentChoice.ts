import { useEffect, useMemo, useState } from "react";
import type { AgentCatalog, ModelChoice } from "@mino/proto";

import { rpc } from "@/client/bridge";
import { minoStore, useMino } from "@/state/store";
import { resolveStartingChoice } from "./models";
import { type ComposerTarget, composerKeyOf, projectIdOf } from "./target";

const NO_CATALOGS: AgentCatalog[] = [];

function useCatalogs(host: string, project: string | null): AgentCatalog[] {
  const known = useMino((s) => s.hosts.find((candidate) => candidate.id === host)?.agents) ?? NO_CATALOGS;
  const [listed, setListed] = useState<AgentCatalog[]>(NO_CATALOGS);

  useEffect(() => {
    let isStale = false;
    rpc(host, "agents/list", { project })
      .then((catalogs) => !isStale && setListed(catalogs))
      .catch(() => !isStale && setListed(NO_CATALOGS));
    return () => {
      isStale = true;
    };
  }, [host, project]);

  return listed.length > 0 ? listed : known;
}

export function useAgentChoice(target: ComposerTarget) {
  const key = composerKeyOf(target);
  const session = target.kind === "session" ? target.session : null;
  const all = useCatalogs(target.host, projectIdOf(target));
  const lastChoice = useMino((s) => s.lastChoice);
  const draftChoice = useMino((s) => s.draftChoices[key]);

  const catalogs = useMemo(
    () => (session ? all.filter((catalog) => catalog.agent === session.agent) : all),
    [all, session?.agent],
  );
  const starting = useMemo(() => resolveStartingChoice(catalogs, lastChoice), [catalogs, lastChoice]);
  const choice: ModelChoice | null = session
    ? (draftChoice ?? { agent: session.agent, model: session.model, effort: session.effort })
    : starting;

  const setChoice = (next: ModelChoice) => {
    if (session) minoStore.getState().setDraftChoice(key, next);
    else minoStore.getState().setLastChoice(next);
  };

  const commands = catalogs.find((catalog) => catalog.agent === choice?.agent)?.commands ?? [];
  return { catalogs, choice, setChoice, commands };
}
