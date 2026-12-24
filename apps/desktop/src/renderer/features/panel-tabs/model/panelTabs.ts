import type { InboxItem } from "@mino/client";
import type { BackgroundTask } from "@mino/proto";
import type { PanelTab } from "@mino/state";

import { bridgeSync, rpc } from "@/shared/api/bridge";
import { showError } from "@/shared/lib/toast";
import { minoStore } from "@/shared/model/store";
import { showPane } from "@/shared/model/windowView";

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

function shortLabel(name: string): string {
  return name.length > MAX_TAB_LABEL ? `${name.slice(0, MAX_TAB_LABEL).trimEnd()}…` : name;
}

export function openTaskOutput({ id, title, entry, subagent = null }: BackgroundTask): void {
  if (entry == null) return;
  minoStore.getState().openPanelTab({
    id: `output-${id}`,
    kind: "output",
    label: shortLabel(title),
    task: { id, entry, subagent },
  });
  showPane("panel");
}

export function openSubagent(subagentId: string, name: string): void {
  minoStore.getState().openPanelTab({
    id: `agent-${subagentId}`,
    kind: "subagent",
    label: shortLabel(name),
    subagentId,
  });
  showPane("panel");
}

export function closeTab(host: string, tab: PanelTab): void {
  if (tab.kind === "preview") void bridgeSync().preview.close(tab.id);
  if (tab.kind === "terminal" && tab.terminalId) {
    void rpc(host, "terminals/close", { id: tab.terminalId }).catch(showError);
  }
  minoStore.getState().closePanelTab(tab.id);
}
