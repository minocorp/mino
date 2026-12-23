import type { InboxItem } from "@mino/client";
import type { Session, UndoScope } from "@mino/proto";
import { routeSessionKey, sessionKey } from "@mino/state";

import { bridgeSync, rpc } from "@/client/bridge";
import { fileManagerName } from "@/lib/editors";
import { isUnknownMethod } from "@/lib/errors";
import { openOverlay } from "@/state/overlay";
import { minoStore } from "@/state/store";
import { showError, showToast } from "@/state/toasts";
import { giveBackDraft } from "./drafts";

export const keyOf = (item: InboxItem) => sessionKey(item.host, item.session.id);

export function openSession(item: InboxItem): void {
  minoStore.getState().navigate({ kind: "session", host: item.host, sessionId: item.session.id });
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

export async function toggleArchived({ host, session }: InboxItem): Promise<void> {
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
  minoStore.getState().setSidebarShown(true);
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

export async function stopSession({ host, id }: { host: string; id: string }): Promise<void> {
  try {
    const draft = await rpc(host, "sessions/stop", { id });
    if (draft) giveBackDraft(sessionKey(host, id), draft);
  } catch (error) {
    showError(error);
  }
}

export async function askToUndoEverything(session: { host: string; id: string }, turn: number): Promise<void> {
  try {
    const preview = await rpc(session.host, "sessions/undo/preview", { id: session.id, turn });
    openOverlay({ kind: "undoTurn", request: { session, turn, preview } });
  } catch (error) {
    if (!isUnknownMethod(error)) return showError(error);
    showToast({
      title: "This computer runs an older Mino",
      detail: "Update Mino there to undo file changes.",
      tone: "error",
    });
  }
}

export async function undoTurn(
  { host, id }: { host: string; id: string },
  turn: number,
  scope: UndoScope,
): Promise<void> {
  try {
    const draft = await rpc(host, "sessions/undo", { id, turn, scope });
    if (draft) giveBackDraft(sessionKey(host, id), draft);
    minoStore.getState().stopReviewing();
  } catch (error) {
    showError(error);
  }
}

export async function deleteSession(item: InboxItem): Promise<void> {
  try {
    const deleted = await rpc(item.host, "sessions/delete", { id: item.session.id });
    closePreviews(keyOf(item));
    if (routeSessionKey(minoStore.getState().route) === keyOf(item))
      minoStore.getState().navigate({ kind: "newSession" });
    if (deleted?.kept_worktree) announceKeptWorktree(item.host, deleted.kept_worktree);
  } catch (error) {
    showError(error);
  }
}

function closePreviews(key: string): void {
  const tabs = minoStore.getState().sessionPanels[key]?.tabs ?? [];
  for (const tab of tabs) if (tab.kind === "preview") void bridgeSync().preview.close(tab.id);
}

function announceKeptWorktree(host: string, path: string): void {
  if (host !== "local") {
    showToast({ title: "Worktree kept", detail: path });
    return;
  }
  showToast({
    title: "Worktree kept",
    detail: "Uncommitted changes were preserved on disk.",
    action: {
      label: `Show in ${fileManagerName(bridgeSync().platform)}`,
      run: () => void bridgeSync().openInEditor("finder", path),
    },
  });
}
