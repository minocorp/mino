import { findFiles } from "@/actions/files";
import { togglePanel, openTerminal } from "@/actions/panel";
import { requestProject } from "@/actions/projects";
import { openSession, startRenaming, stopSession } from "@/actions/sessions";
import { bridgeSync } from "@/client/bridge";
import { focusedTitleField } from "@/lib/titleField";
import { getActiveItem } from "@/state/activeItem";
import { closeOverlay, openOverlay, toggleSearch, useOverlay } from "@/state/overlay";
import { getNextNeededItem, getNumberedItem } from "@/state/sidebar";
import { minoStore } from "@/state/store";
import { showError } from "@/state/toasts";
import { sessionCommands, type ShortcutCommand } from "./shortcuts";

type Command = ShortcutCommand | "rename-session" | "show-logs";

const COMMANDS: Record<Command, () => void> = {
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

function isCommand(name: string): name is Command {
  return Object.hasOwn(COMMANDS, name);
}

export function runCommand(name: string): void {
  if (isCommand(name)) COMMANDS[name]();
}
