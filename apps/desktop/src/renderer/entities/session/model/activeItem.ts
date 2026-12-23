import { buildInbox, type InboxItem } from "@mino/client";
import type { MinoStoreState } from "@mino/state";

import { minoStore, useMino } from "@/shared/model/store";

type Source = Pick<MinoStoreState, "hosts" | "route">;

let cached: (Source & { item: InboxItem | null }) | null = null;

function findActiveItem({ hosts, route }: Source): InboxItem | null {
  if (route.kind !== "session") return null;
  const items = buildInbox(hosts, true).flatMap((section) => section.items);
  return items.find((item) => item.host === route.host && item.session.id === route.sessionId) ?? null;
}

function selectActiveItem({ hosts, route }: Source): InboxItem | null {
  if (cached?.hosts !== hosts || cached.route !== route) {
    cached = { hosts, route, item: findActiveItem({ hosts, route }) };
  }
  return cached.item;
}

export function getActiveItem(): InboxItem | null {
  return selectActiveItem(minoStore.getState());
}

export function useActiveItem(): InboxItem | null {
  return useMino(selectActiveItem);
}

export function canViewFiles({ session, isOffline }: InboxItem): boolean {
  return Boolean(session.project) && !isOffline;
}

export function useCanViewFiles(): boolean {
  return useMino((state) => {
    const item = selectActiveItem(state);
    return item !== null && canViewFiles(item);
  });
}
