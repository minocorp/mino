import type { KnownHost, Session } from "@mino/client";

import type { SessionRef } from "../workspace";

export const NO_PROJECT = "No project";

export type Grouping = "none" | "status" | "project" | "host";

export type StatusGroup = "Needs you" | "Working" | "Idle";

export type ListItem = {
  ref: SessionRef;
  session: Session;
  host: KnownHost;
  project: string;
};

export type ListGroup = {
  name: string;
  isOffline: boolean;
  items: ListItem[];
};

export type Held = {
  ref: SessionRef;
  group: StatusGroup;
};

const STATUS_ORDER: readonly string[] = ["Needs you", "Working", "Idle"] satisfies StatusGroup[];

export function listSessions(hosts: readonly KnownHost[]): ListItem[] {
  return hosts
    .flatMap((host) =>
      host.sessions.map((session) => ({
        ref: { host: host.id, id: session.id },
        session,
        host,
        project: host.projects.find(({ id }) => id === session.project)?.name ?? NO_PROJECT,
      })),
    )
    .sort((left, right) => right.session.updated_at_ms - left.session.updated_at_ms);
}

export function searchSessions(items: ListItem[], query: string): ListItem[] {
  const words = query.trim().toLowerCase();
  return items.filter(({ session, host, project }) =>
    `${session.title} ${project} ${host.name}`.toLowerCase().includes(words),
  );
}

export function statusGroup({ session, host }: ListItem): StatusGroup {
  if (host.isOffline) {
    return "Idle";
  }
  if (session.status === "working") {
    return "Working";
  }
  const needsYou = session.is_unread || session.status === "question" || session.status === "failed";
  return needsYou ? "Needs you" : "Idle";
}

export function groupSessions(items: ListItem[], grouping: Grouping, held: Held | null): ListGroup[] {
  const groups = new Map<string, ListGroup>();
  for (const item of items) {
    const name = groupName(item, grouping, held);
    const group = groups.get(name) ?? {
      name,
      isOffline: grouping === "host" && item.host.isOffline,
      items: [],
    };
    group.items.push(item);
    groups.set(name, group);
  }
  const listed = [...groups.values()];
  return grouping === "status" ? listed.sort(byStatus) : listed;
}

export function isSameSession(left: SessionRef | null, right: SessionRef | null): boolean {
  return left?.host === right?.host && left?.id === right?.id;
}

function groupName(item: ListItem, grouping: Grouping, held: Held | null): string {
  switch (grouping) {
    case "none":
      return "";
    case "project":
      return item.project;
    case "host":
      return item.host.name;
    case "status": {
      const group = statusGroup(item);
      const isHeld = held !== null && group === "Idle" && isSameSession(held.ref, item.ref);
      return isHeld ? held.group : group;
    }
  }
}

function byStatus(left: ListGroup, right: ListGroup): number {
  return STATUS_ORDER.indexOf(left.name) - STATUS_ORDER.indexOf(right.name);
}
