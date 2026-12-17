import { useEffect, useState } from "react";

import type { AgentCatalog, KnownHost } from "@mino/client";

import { useWorkspace } from "../use-workspace";

type Listed = {
  key: string;
  catalogs: readonly AgentCatalog[];
};

export function useCatalogs({ id, isOffline, agents }: KnownHost, project?: string): readonly AgentCatalog[] {
  const { hosts } = useWorkspace();
  const [listed, setListed] = useState<Listed | null>(null);
  const key = `${id}/${project ?? ""}`;

  useEffect(() => {
    if (isOffline) {
      return;
    }
    let isCurrent = true;
    hosts
      .link(id)
      .agents(project)
      .then((catalogs) => isCurrent && setListed({ key, catalogs }))
      .catch(() => undefined);
    return () => {
      isCurrent = false;
    };
  }, [hosts, id, isOffline, project, key]);

  return listed?.key === key ? listed.catalogs : agents;
}
