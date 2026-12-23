import { isHostOffline, type KnownHost } from "@mino/client";
import type { Project } from "@mino/proto";
import type { Place } from "@mino/state";

export interface ChosenPlace {
  host: KnownHost;
  project: Project | null;
}

interface ProjectChoice {
  id: string;
  name: string;
  note: string | null;
  place: Place;
  isOffline: boolean;
  isChosen: boolean;
}

interface HostChoice {
  host: KnownHost;
  place: Place;
}

export function resolvePlace(hosts: KnownHost[], place: Place): ChosenPlace | null {
  const host =
    hosts.find((candidate) => candidate.id === place.host && !isHostOffline(candidate.state)) ??
    hosts.find((candidate) => candidate.isLocal) ??
    hosts[0];
  if (!host) return null;
  return { host, project: host.projects.find((project) => project.id === place.project) ?? null };
}

export function listProjectChoices(hosts: KnownHost[], chosen: ChosenPlace): ProjectChoice[] {
  const located = hosts.flatMap((host) => host.projects.map((project) => ({ host, project })));

  const toChoice = ({ host, project }: (typeof located)[number], note: string | null): ProjectChoice => ({
    id: `${host.id}/${project.id}`,
    name: project.name,
    note,
    place: { host: host.id, project: project.id },
    isOffline: isHostOffline(host.state),
    isChosen: host.id === chosen.host.id && project.id === chosen.project?.id,
  });

  return [...Map.groupBy(located, ({ project }) => project.name).values()].flatMap((sameName) => {
    const isAmbiguous = new Set(sameName.map(({ host }) => host.id)).size < sameName.length;
    if (isAmbiguous) return sameName.map((location) => toChoice(location, location.project.path));
    const preferred =
      sameName.find(({ host }) => host.id === chosen.host.id) ??
      sameName.find(({ host }) => !isHostOffline(host.state)) ??
      sameName[0];
    return toChoice(preferred, null);
  });
}

export function listHostChoices(hosts: KnownHost[], { project }: ChosenPlace): HostChoice[] {
  if (!project) return hosts.map((host) => ({ host, place: { host: host.id, project: null } }));
  return hosts.flatMap((host) => {
    const same = host.projects.find((candidate) => candidate.name === project.name);
    return same ? [{ host, place: { host: host.id, project: same.id } }] : [];
  });
}
