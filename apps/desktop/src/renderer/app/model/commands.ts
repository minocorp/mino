import { findFiles, focusedTitleField, getActiveItem, openSession, startRenaming } from "@/entities/session";
import { requestProject } from "@/features/add-project";
import { openTerminal, togglePanel } from "@/features/panel-tabs";
import { stopSession } from "@/features/stop-session";
import { bridgeSync } from "@/shared/api/bridge";
import { sessionCommands } from "@/shared/config/shortcuts";
import { showError } from "@/shared/lib/toast";
import type { Command } from "@/shared/model/commands";
import { closeOverlay, openOverlay, toggleSearch, useOverlay } from "@/shared/model/overlay";
import { minoStore } from "@/shared/model/store";
import { getNextNeededItem, getNumberedItem } from "@/widgets/sidebar";

export const COMMANDS: Record<Command, () => void> = {
  "new-session": () => minoStore.getState().navigate({ kind: "newSession" }),
  "open-search": toggleSearch,
  "toggle-sidebar": () => {
    const { sidebarShown, setSidebarShown } = minoStore.getState();
    focusedTitleField()?.blur();
    setSidebarShown(!sidebarShown);
  },
  "nav-back": () => minoStore.getState().goBack(),
  "nav-forward": () => minoStore.getState().goForward(),
  "toggle-panel": togglePanel,
  "new-terminal": () => {
    const item = getActiveItem();
    if (item) void openTerminal(item);
  },
  "find-file": findFiles,
  "add-project": () => void requestProject(),
  "next-needed": () => {
    const item = getNextNeededItem();
    if (item) openSession(item);
  },
  "stop-session": () => {
    const item = getActiveItem();
    if (item?.session.status === "working") void stopSession({ host: item.host, id: item.session.id });
  },
  "open-settings": () => openOverlay({ kind: "settings", tab: "computer" }),
  "open-shortcuts": () => openOverlay({ kind: "settings", tab: "shortcuts" }),
  "rename-session": () => {
    const item = getActiveItem();
    if (item) startRenaming(item);
  },
  "show-logs": () => void showLogs().catch(showError),
  ...sessionCommands((number) => () => openNumberedSession(number)),
};

function openNumberedSession(number: number): void {
  const { overlay } = useOverlay.getState();
  if (overlay && overlay.kind !== "search") return;
  const item = getNumberedItem(number);
  if (!item) return;
  closeOverlay();
  openSession(item);
}

async function showLogs(): Promise<void> {
  const failure = await bridgeSync().openLogFile();
  if (failure) throw new Error(failure);
}
