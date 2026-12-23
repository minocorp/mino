import { useMemo } from "react";
import { create } from "zustand";
import { buildInbox, type InboxItem } from "@mino/client";
import { type MinoStoreState, routeSessionKey, sessionKey } from "@mino/state";

import { getActiveItem } from "./activeItem";
import { attentionOfItem, groupSessions, type HeldItem, type SessionGroup } from "./groupSessions";
import { minoStore, useMino } from "./store";

const MAX_NUMBERED = 9;

type Source = Pick<MinoStoreState, "hosts" | "groupBy" | "sortBy" | "showArchived">;

const useSidebar = create<{ held: HeldItem | null; numberedKeys: string[] | null }>(() => ({
  held: null,
  numberedKeys: null,
}));

const keyOf = (item: InboxItem) => sessionKey(item.host, item.session.id);

minoStore.subscribe(({ route }, previous) => {
  if (route === previous.route) return;
  const item = getActiveItem();
  if (item) useSidebar.setState({ held: { key: keyOf(item), attention: attentionOfItem(item) } });
});

function buildGroups({ hosts, showArchived, groupBy, sortBy }: Source, held: HeldItem | null): SessionGroup[] {
  const items = buildInbox(hosts, showArchived).flatMap((section) => section.items);
  return groupSessions(items, { groupBy, sortBy, held });
}

function getGroups(): SessionGroup[] {
  return buildGroups(minoStore.getState(), useSidebar.getState().held);
}

function getItems(): InboxItem[] {
  return getGroups().flatMap((group) => group.items);
}

function getVisibleItems(): InboxItem[] {
  const { collapsedGroups } = minoStore.getState();
  return getGroups()
    .filter((group) => !isGroupCollapsed(group, collapsedGroups))
    .flatMap((group) => group.items);
}

export function isGroupCollapsed(group: SessionGroup, collapsedGroups: Record<string, boolean>): boolean {
  return group.isCollapsible && Boolean(collapsedGroups[group.key]);
}

export function useSidebarGroups(): SessionGroup[] {
  const hosts = useMino((s) => s.hosts);
  const groupBy = useMino((s) => s.groupBy);
  const sortBy = useMino((s) => s.sortBy);
  const showArchived = useMino((s) => s.showArchived);
  const held = useSidebar((s) => s.held);
  return useMemo(
    () => buildGroups({ hosts, groupBy, sortBy, showArchived }, held),
    [hosts, groupBy, sortBy, showArchived, held],
  );
}

export function useNumberedKeys(): string[] | null {
  return useSidebar((s) => s.numberedKeys);
}

export function freezeNumbers(): void {
  useSidebar.setState({ numberedKeys: getVisibleItems().slice(0, MAX_NUMBERED).map(keyOf) });
}

export function releaseNumbers(): void {
  useSidebar.setState({ numberedKeys: null });
}

export function getNumberedItem(number: number): InboxItem | null {
  const { numberedKeys } = useSidebar.getState();
  if (!numberedKeys) return getVisibleItems()[number - 1] ?? null;
  return getItems().find((item) => keyOf(item) === numberedKeys[number - 1]) ?? null;
}

export function getNextNeededItem(): InboxItem | null {
  const items = getItems();
  const activeKey = routeSessionKey(minoStore.getState().route);
  const next = items.findIndex((item) => keyOf(item) === activeKey) + 1;
  const isNeeded = (item: InboxItem) => !item.session.is_archived && attentionOfItem(item) === "needs_you";
  return [...items.slice(next), ...items.slice(0, next)].find(isNeeded) ?? null;
}
