import type { InboxItem } from "@mino/client";
import { routeSessionKey } from "@mino/state";

import { keyOf } from "@/entities/session";
import { bridgeSync, rpc } from "@/shared/api/bridge";
import { fileManagerName } from "@/shared/config/editors";
import { showError, showToast } from "@/shared/lib/toast";
import { minoStore } from "@/shared/model/store";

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
