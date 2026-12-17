import { LOCAL_HOST, type KnownHost, type Project } from "@mino/client";

import type { Place } from "../workspace";

export type ProjectChoice = {
  key: string;
  name: string;
  note: string;
  place: Place;
  isOffline: boolean;
  isChosen: boolean;
};

export type HostChoice = {
  host: KnownHost;
  place: Place;
};

export type ChosenPlace = {
  host: KnownHost;
  project: Project | null;
};

type Located = {
  host: KnownHost;
  project: Project;
};

export function resolvePlace(hosts: readonly KnownHost[], { host: id, project }: Place): ChosenPlace | null {
  const host = hosts.find((known) => known.id === id && !known.isOffline) ?? hosts.find((known) => known.isLocal);
  return host ? { host, project: host.projects.find((known) => known.id === project) ?? null } : null;
}

export function projectChoices(hosts: readonly KnownHost[], chosen: ChosenPlace): ProjectChoice[] {
  return [...byName(hosts)].flatMap(([name, located]) => {
    const isAmbiguous = new Set(located.map(({ host }) => host.id)).size < located.length;
    if (isAmbiguous) {
      return located.map((one) => projectChoice(name, one.project.path, one, chosen));
    }
    const here = located.find(({ host }) => host === chosen.host);
    const online = located.find(({ host }) => !host.isOffline);
    return [projectChoice(name, "", here ?? online ?? located[0], chosen)];
  });
}

export function hostChoices(hosts: readonly KnownHost[], { project }: ChosenPlace): HostChoice[] {
  return hosts.flatMap((host) => {
    const same = host.projects.find(({ name }) => name === project?.name);
    if (project && !same) {
      return [];
    }
    return [{ host, place: { host: host.id, project: same?.id ?? null } }];
  });
}

export function noProject(host: KnownHost): Place {
  return { host: host.isOffline ? LOCAL_HOST : host.id, project: null };
}

function byName(hosts: readonly KnownHost[]): Map<string, Located[]> {
  const names = new Map<string, Located[]>();
  for (const host of hosts) {
    for (const project of host.projects) {
      names.set(project.name, [...(names.get(project.name) ?? []), { host, project }]);
    }
  }
  return names;
}

function projectChoice(name: string, note: string, { host, project }: Located, chosen: ChosenPlace): ProjectChoice {
  return {
    key: `${host.id}/${project.id}`,
    name,
    note,
    place: { host: host.id, project: project.id },
    isOffline: host.isOffline,
    isChosen: host.id === chosen.host.id && project.id === chosen.project?.id,
  };
}
