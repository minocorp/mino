import { useCallback, useEffect, useMemo, useState } from "react";
import type { AgentCatalog, ModelChoice } from "@mino/proto";

import { useIsConnected } from "@/entities/host";
import { bridgeSync, rpc } from "@/shared/api/bridge";
import { showError, showToast } from "@/shared/lib/toast";
import { minoStore, useMino } from "@/shared/model/store";
import { resolveStartingChoice } from "./models";
import { composerKeyOf, type ComposerTarget, projectIdOf } from "./target";

const NO_CATALOGS: AgentCatalog[] = [];

function hasModels(catalogs: AgentCatalog[]): boolean {
  return catalogs.some(({ models }) => models.length > 0);
}

function useCatalogs(host: string, project: string | null) {
  const known = useMino((s) => s.hosts.find((candidate) => candidate.id === host)?.agents) ?? NO_CATALOGS;
  const isConnected = useIsConnected(host);
  const [listed, setListed] = useState<AgentCatalog[]>(NO_CATALOGS);

  useEffect(() => {
    if (!isConnected) return;
    let isStale = false;
    rpc(host, "agents/list", { project })
      .then((catalogs) => !isStale && setListed(catalogs))
      .catch(() => !isStale && setListed(NO_CATALOGS));
    return () => {
      isStale = true;
    };
  }, [host, project, isConnected]);

  const check = useCallback(async () => {
    const list = () => rpc(host, "agents/list", { project });
    try {
      let catalogs = await list();
      if (host === "local" && !hasModels(catalogs)) {
        await bridgeSync().restartIdleDaemon();
        catalogs = await list();
      }
      setListed(catalogs);
      if (!hasModels(catalogs)) {
        showToast({ title: "Still not found", detail: "If you just installed it, quit Mino and open it again." });
      }
    } catch (error) {
      showError(error);
    }
  }, [host, project]);

  return { catalogs: listed.length > 0 ? listed : known, check };
}

export function useAgentChoice(target: ComposerTarget) {
  const key = composerKeyOf(target);
  const session = target.kind === "session" ? target.session : null;
  const { catalogs: all, check } = useCatalogs(target.host, projectIdOf(target));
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
  const isAgentMissing = all.length > 0 && !hasModels(all) && all.every((catalog) => catalog.error);
  return { catalogs, choice, setChoice, commands, missing: isAgentMissing ? { catalogs: all, check } : null };
}
