import { type Attention, attentionOf, type InboxItem, isHostOffline, type KnownHost } from "@mino/client";
import type { Project } from "@mino/proto";
import { type GroupBy, type Place, sessionKey, type SortBy } from "@mino/state";

export interface SessionGroup {
  key: string;
  label: string;
  items: InboxItem[];
  isCollapsible: boolean;
}

export interface ProjectGroup extends SessionGroup {
  path: string | null;
  place: Place | null;
}

interface LocatedProject {
  host: KnownHost;
  project: Project;
}

export interface HeldItem {
  key: string;
  attention: Attention;
  isRenaming?: boolean;
}

const ATTENTION_LABELS: Record<Attention, string> = {
  needs_you: "Needs you",
  working: "Working",
  idle: "Idle",
};

const NO_PROJECT = "No project";

export function attentionOfItem({ session, isOffline }: InboxItem): Attention {
  return attentionOf(session, isOffline);
}

export function shownAttention(item: InboxItem, held: HeldItem[]): Attention {
  const attention = attentionOfItem(item);
  const place = held.find(({ key }) => key === sessionKey(item.host, item.session.id));
  return place && (place.isRenaming || attention === "idle") ? place.attention : attention;
}

function compareItems(sortBy: SortBy) {
  return (a: InboxItem, b: InboxItem) => {
    const pinned = Number(Boolean(b.session.is_pinned)) - Number(Boolean(a.session.is_pinned));
    if (pinned !== 0) return pinned;
    if (sortBy === "name") return a.session.title.localeCompare(b.session.title);
    return compareRecency(a, b);
  };
}

function compareRecency(a: InboxItem, b: InboxItem): number {
  return b.session.updated_at_ms - a.session.updated_at_ms;
}

function groupByAttention(items: InboxItem[], held: HeldItem[]): SessionGroup[] {
  const archived = items.filter((item) => item.session.is_archived);
  const active = Object.groupBy(
    items.filter((item) => !item.session.is_archived),
    (item) => shownAttention(item, held),
  );
  const [asking = [], finished = []] = [true, false].map((isAsking) =>
    (active.needs_you ?? []).filter(({ session }) => (session.status !== "idle") === isAsking),
  );
  const groups = [
    { key: "needs_you", label: ATTENTION_LABELS.needs_you, members: asking },
    { key: "working", label: ATTENTION_LABELS.working, members: active.working ?? [] },
    { key: "finished", label: "Finished", members: finished },
    { key: "idle", label: ATTENTION_LABELS.idle, members: active.idle ?? [] },
  ].map(({ key, label, members }) => ({
    key,
    label,
    items: members.toSorted(compareItems("updated")),
    isCollapsible: true,
  }));
  groups.push({ key: "archived", label: "Archived", items: archived, isCollapsible: true });
  return groups.filter((group) => group.items.length > 0);
}

function groupByLabel(prefix: string, items: InboxItem[], sortBy: SortBy, labelOf: (item: InboxItem) => string) {
  const groups = [...Map.groupBy(items, labelOf)].map(([label, members]) => ({
    key: `${prefix}:${label}`,
    label,
    items: members.toSorted(compareItems(sortBy)),
    isCollapsible: true,
  }));
  return sortBy === "name" ? groups.sort((a, b) => a.label.localeCompare(b.label)) : groups;
}

export function groupByProject(items: InboxItem[], hosts: KnownHost[], sortBy: SortBy): ProjectGroup[] {
  const itemsByPlace = Map.groupBy(items, (item) => item.project && placeKey(item.host, item.session.project));

  const toGroup = (key: string, label: string, path: string | null, located: LocatedProject[]): ProjectGroup => {
    const members = located.flatMap(({ host, project }) => itemsByPlace.get(placeKey(host.id, project.id)) ?? []);
    const available = located.find(({ host }) => !isHostOffline(host.state));
    const place = available ? { host: available.host.id, project: available.project.id } : null;
    return {
      key: `proj:${key}`,
      label,
      path,
      items: members.toSorted(compareItems(sortBy)),
      isCollapsible: true,
      place: latestPlace(members) ?? place,
    };
  };

  const located = hosts.flatMap((host) => host.projects.map((project) => ({ host, project })));
  const groups = [...Map.groupBy(located, ({ project }) => project.name)].flatMap(([name, sameName]) => {
    const isAmbiguous = new Set(sameName.map(({ host }) => host.id)).size < sameName.length;
    if (!isAmbiguous) return [toGroup(name, name, null, sameName)];
    return sameName.map((each) => toGroup(placeKey(each.host.id, each.project.id), name, each.project.path, [each]));
  });

  const loose = itemsByPlace.get(null) ?? [];
  groups.push({
    key: "loose",
    label: NO_PROJECT,
    path: null,
    items: loose.toSorted(compareItems(sortBy)),
    isCollapsible: true,
    place: latestPlace(loose),
  });
  return groups.filter((group) => group.items.length > 0 || (group.key !== "loose" && group.place));
}

function placeKey(host: string, project: string | null | undefined): string {
  return `${host}/${project}`;
}

function latestPlace(items: InboxItem[]): Place | null {
  const [latest] = items.filter((item) => !item.isOffline).toSorted(compareRecency);
  if (!latest) return null;
  return { host: latest.host, project: latest.project ? (latest.session.project ?? null) : null };
}

export function groupSessions(
  items: InboxItem[],
  {
    groupBy,
    sortBy,
    held,
  }: {
    groupBy: Exclude<GroupBy, "project">;
    sortBy: SortBy;
    held: HeldItem[];
  },
): SessionGroup[] {
  switch (groupBy) {
    case "status":
      return groupByAttention(items, held);
    case "host":
      return groupByLabel("host", items, sortBy, (item) => item.hostName);
    case "none":
      if (items.length === 0) return [];
      return [{ key: "flat", label: "Sessions", items: items.toSorted(compareItems(sortBy)), isCollapsible: false }];
  }
}
