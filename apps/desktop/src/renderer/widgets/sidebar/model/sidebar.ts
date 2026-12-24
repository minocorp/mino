import { useMemo } from "react";
import { create } from "zustand";
import { buildInbox, type InboxItem } from "@mino/client";
import { type MinoStoreState, routeSessionKey } from "@mino/state";

import { getActiveItem, keyOf } from "@/entities/session";
import { minoStore, useMino } from "@/shared/model/store";
import {
  attentionOfItem,
  groupByProject,
  groupSessions,
  type HeldItem,
  type ProjectGroup,
  type SessionGroup,
  shownAttention,
} from "./groupSessions";

const MAX_NUMBERED = 9;
const DOUBLE_CLICK_MS = 500;

type Source = Pick<MinoStoreState, "hosts" | "groupBy" | "sortBy" | "showArchived">;

interface SidebarState {
  opened: HeldItem[];
  renaming: HeldItem | null;
  numberedKeys: string[] | null;
}

const useSidebar = create<SidebarState>(() => ({
  opened: [],
  renaming: null,
  numberedKeys: null,
}));

minoStore.subscribe(({ route, renamingKey }, previous) => {
  if (route !== previous.route) holdOpened();
  if (renamingKey !== previous.renamingKey) holdRenaming(renamingKey);
});

let settling: ReturnType<typeof setTimeout> | undefined;

function holdOpened(): void {
  const item = getActiveItem();
  if (!item) return;
  const { opened } = useSidebar.getState();
  const latest = { key: keyOf(item), attention: shownAttention(item, opened) };
  useSidebar.setState({ opened: [latest, ...opened.filter(({ key }) => key !== latest.key)] });
  clearTimeout(settling);
  settling = setTimeout(() => useSidebar.setState({ opened: [latest] }), DOUBLE_CLICK_MS);
}

function holdRenaming(renamingKey: string | null): void {
  const item = getItems().find((each) => keyOf(each) === renamingKey);
  const attention = item && shownAttention(item, useSidebar.getState().opened);
  useSidebar.setState({ renaming: attention ? { key: keyOf(item), attention, isRenaming: true } : null });
}

function heldItems({ opened, renaming }: Pick<SidebarState, "opened" | "renaming">): HeldItem[] {
  return renaming ? [renaming, ...opened] : opened;
}

function buildGroups({ hosts, showArchived, groupBy, sortBy }: Source, held: HeldItem[]): SessionGroup[] {
  const items = buildInbox(hosts, showArchived).flatMap((section) => section.items);
  return groupBy === "project"
    ? groupByProject(items, hosts, sortBy)
    : groupSessions(items, { groupBy, sortBy, held });
}

function getGroups(): SessionGroup[] {
  return buildGroups(minoStore.getState(), heldItems(useSidebar.getState()));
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

export function isProjectGroup(group: SessionGroup): group is ProjectGroup {
  return "place" in group;
}

export function isGroupCollapsed(group: SessionGroup, collapsedGroups: Record<string, boolean>): boolean {
  return group.isCollapsible && Boolean(collapsedGroups[group.key]);
}

export function useSidebarGroups(): SessionGroup[] {
  const hosts = useMino((s) => s.hosts);
  const groupBy = useMino((s) => s.groupBy);
  const sortBy = useMino((s) => s.sortBy);
  const showArchived = useMino((s) => s.showArchived);
  const opened = useSidebar((s) => s.opened);
  const renaming = useSidebar((s) => s.renaming);
  return useMemo(
    () => buildGroups({ hosts, groupBy, sortBy, showArchived }, heldItems({ opened, renaming })),
    [hosts, groupBy, sortBy, showArchived, opened, renaming],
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
