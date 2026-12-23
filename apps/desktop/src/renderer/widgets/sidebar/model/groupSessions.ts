import { type Attention, attentionOf, type InboxItem } from "@mino/client";
import { type GroupBy, sessionKey, type SortBy } from "@mino/state";

export interface SessionGroup {
  key: string;
  label: string;
  items: InboxItem[];
  isCollapsible: boolean;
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
    return b.session.updated_at_ms - a.session.updated_at_ms;
  };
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

export function groupSessions(
  items: InboxItem[],
  {
    groupBy,
    sortBy,
    held,
  }: {
    groupBy: GroupBy;
    sortBy: SortBy;
    held: HeldItem[];
  },
): SessionGroup[] {
  switch (groupBy) {
    case "status":
      return groupByAttention(items, held);
    case "project":
      return groupByLabel("proj", items, sortBy, (item) => item.project ?? NO_PROJECT);
    case "host":
      return groupByLabel("host", items, sortBy, (item) => item.hostName);
    case "none":
      if (items.length === 0) return [];
      return [{ key: "flat", label: "Sessions", items: items.toSorted(compareItems(sortBy)), isCollapsible: false }];
  }
}
