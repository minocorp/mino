import type { InboxItem } from "@mino/client";
import type { UndoScope } from "@mino/proto";
import { routeSessionKey, sessionKey } from "@mino/state";

import { bridgeSync, rpc } from "@/client/bridge";
import { minoStore } from "@/state/store";
import { showError, showToast } from "@/state/toasts";
import { giveBackDraft } from "./drafts";

const REVIEW_EFFORT = "high";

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
  try {
    await rpc(host, "sessions/archive", { id: session.id, archived });
    showToast({ title: `${archived ? "Archived" : "Restored"} “${session.title}”` });
  } catch (error) {
    showError(error);
  }
}

export function startRenaming(item: InboxItem): void {
  if (item.isOffline) return;
  minoStore.getState().setSidebarShown(true);
  minoStore.getState().setRenamingKey(keyOf(item));
}

export async function renameSession({ host, session }: InboxItem, title: string): Promise<void> {
  const next = title.trim();
  if (!next || next === session.title) return;
  await rpc(host, "sessions/rename", { id: session.id, title: next }).catch(showError);
}

export async function stopSession({ host, id }: { host: string; id: string }): Promise<void> {
  try {
    const draft = await rpc(host, "sessions/stop", { id });
    if (draft) giveBackDraft(sessionKey(host, id), draft);
  } catch (error) {
    showError(error);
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
    action: { label: "Show in Finder", run: () => void bridgeSync().openInEditor("finder", path) },
  });
}

export async function reviewWithAnotherModel({ host, session }: InboxItem): Promise<void> {
  const reviewer = session.agent === "claude" ? "codex" : "claude";
  const knownHost = minoStore.getState().hosts.find((candidate) => candidate.id === host);
  const models = knownHost?.agents.find((catalog) => catalog.agent === reviewer)?.models ?? [];
  const model = models.find((candidate) => candidate.is_default) ?? models[0];
  try {
    const created = await rpc(host, "sessions/start", {
      project: session.project,
      checkout: { kind: "current" },
      agent: reviewer,
      model: model?.id ?? "default",
      effort: REVIEW_EFFORT,
      text: `Review the current uncommitted git diff for session "${session.title}" and report any bugs, edge cases, or regressions.`,
    });
    minoStore.getState().navigate({ kind: "session", host, sessionId: created.id });
    showToast({ title: `Started a review with ${reviewer === "claude" ? "Claude" : "Codex"}` });
  } catch (error) {
    showError(error);
  }
}
