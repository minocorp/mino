import type { InboxItem } from "@mino/client";
import type { Session } from "@mino/proto";
import { sessionKey } from "@mino/state";

import { rpc } from "@/shared/api/bridge";
import { showError, showToast } from "@/shared/lib/toast";
import { minoStore } from "@/shared/model/store";
import { returnToChat, showSidebar } from "@/shared/model/windowView";

export const keyOf = (item: InboxItem) => sessionKey(item.host, item.session.id);

type SessionOnHost = Pick<InboxItem, "host" | "session">;

export function openSession(item: InboxItem): void {
  minoStore.getState().navigate({ kind: "session", host: item.host, sessionId: item.session.id });
  returnToChat();
  if (item.session.is_unread && !item.isOffline) markRead(item);
}

export function markRead({ host, session }: InboxItem): void {
  void rpc(host, "sessions/read", { id: session.id }).catch(showError);
}

export function markUnread({ host, session }: InboxItem): void {
  void rpc(host, "sessions/unread", { id: session.id, unread: true }).catch(showError);
}

export function togglePinned({ host, session }: InboxItem): void {
  void rpc(host, "sessions/pin", { id: session.id, pinned: !session.is_pinned }).catch(showError);
}

export async function toggleArchived({ host, session }: SessionOnHost): Promise<void> {
  const archived = !session.is_archived;
  const undo = () =>
    session.is_pinned
      ? rpc(host, "sessions/pin", { id: session.id, pinned: true })
      : rpc(host, "sessions/archive", { id: session.id, archived: !archived });
  try {
    await rpc(host, "sessions/archive", { id: session.id, archived });
    showToast({
      title: `${archived ? "Archived" : "Restored"} “${session.title}”`,
      action: { label: "Undo", run: () => void undo().catch(showError) },
    });
  } catch (error) {
    showError(error);
  }
}

export function startRenaming(item: InboxItem): void {
  if (item.isOffline) return;
  showSidebar();
  minoStore.getState().setRenamingKey(keyOf(item));
}

export async function renameSession(item: InboxItem, title: string): Promise<void> {
  const { host, session } = item;
  const next = title.trim();
  if (!next || next === session.title) return;
  showTitle(item, next);
  try {
    await rpc(host, "sessions/rename", { id: session.id, title: next });
  } catch (error) {
    showTitle(item, session.title);
    showError(error);
  }
}

function showTitle({ host, session }: InboxItem, title: string): void {
  const { hosts, setHosts } = minoStore.getState();
  const retitled = (sessions: Session[]) =>
    sessions.map((each) => (each.id === session.id ? { ...each, title } : each));
  setHosts(hosts.map((each) => (each.id === host ? { ...each, sessions: retitled(each.sessions) } : each)));
}
