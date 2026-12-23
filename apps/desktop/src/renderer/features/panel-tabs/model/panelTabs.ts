import type { InboxItem } from "@mino/client";
import type { PanelTab } from "@mino/state";

import { bridgeSync, rpc } from "@/shared/api/bridge";
import { showError } from "@/shared/lib/toast";
import { minoStore } from "@/shared/model/store";

const MAX_TAB_LABEL = 24;
const INITIAL_TERMINAL_SIZE = { cols: 80, rows: 24 };
export const DEFAULT_PREVIEW_URL = "http://localhost:5173";

export async function openTerminal({ host, session, isOffline }: InboxItem): Promise<void> {
  if (isOffline) return;
  try {
    const terminal = await rpc(host, "terminals/open", { session: session.id, size: INITIAL_TERMINAL_SIZE });
    minoStore.getState().openPanelTab({
      id: `term-${terminal.id}`,
      kind: "terminal",
      label: `Terminal ${terminal.number}`,
      terminalId: terminal.id,
      terminalNumber: terminal.number,
    });
  } catch (error) {
    showError(error);
  }
}

export function openPreview(): void {
  minoStore.getState().openPanelTab({
    id: `preview-${Date.now()}`,
    kind: "preview",
    label: "Preview",
    previewUrl: DEFAULT_PREVIEW_URL,
  });
}

export function openSubagent(subagentId: string, name: string): void {
  minoStore.getState().openPanelTab({
    id: `agent-${subagentId}`,
    kind: "subagent",
    label: name.length > MAX_TAB_LABEL ? `${name.slice(0, MAX_TAB_LABEL).trimEnd()}…` : name,
    subagentId,
  });
}

export function closeTab(host: string, tab: PanelTab): void {
  if (tab.kind === "preview") void bridgeSync().preview.close(tab.id);
  if (tab.kind === "terminal" && tab.terminalId) {
    void rpc(host, "terminals/close", { id: tab.terminalId }).catch(showError);
  }
  minoStore.getState().closePanelTab(tab.id);
}

export function togglePanel(): void {
  const { route, panelOpen, setPanelOpen } = minoStore.getState();
  if (route.kind === "session") setPanelOpen(!panelOpen);
}
