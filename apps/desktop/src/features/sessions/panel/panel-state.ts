import type { Terminal } from "@mino/client";

export type ChangesTab = { kind: "changes"; turn: number | null; path: string | null };

export type TerminalTab = { kind: "terminal"; id: string; number: number };

export type PanelTab = ChangesTab | TerminalTab;

export type SessionPanel = {
  isOpen: boolean;
  tabs: readonly PanelTab[];
  active: number;
};

export type Panels = {
  width: number;
  sessions: Readonly<Record<string, SessionPanel>>;
};

export const PANEL_WIDTH = 460;
export const CLOSED_PANEL: SessionPanel = { isOpen: false, tabs: [], active: 0 };

const REMEMBERED_SESSIONS = 100;
const ALL_CHANGES: ChangesTab = { kind: "changes", turn: null, path: null };

export function tabKey(tab: PanelTab): string {
  return tab.kind === "changes" ? "changes" : tab.id;
}

export function tabId(tab: PanelTab): string {
  return `panel-tab-${tabKey(tab)}`;
}

export function tabPanelId(tab: PanelTab): string {
  return `panel-${tabKey(tab)}`;
}

export function tabLabel(tab: PanelTab): string {
  return tab.kind === "changes" ? "Changes" : `Terminal ${tab.number}`;
}

export function reviewedTurn({ isOpen, tabs, active }: SessionPanel): number | null {
  const tab = tabs[active];
  return isOpen && tab?.kind === "changes" ? tab.turn : null;
}

export function togglePanel(panel: SessionPanel): SessionPanel {
  if (panel.isOpen) {
    return { ...panel, isOpen: false };
  }
  if (panel.tabs.length === 0) {
    return { isOpen: true, tabs: [ALL_CHANGES], active: 0 };
  }
  return { ...panel, isOpen: true };
}

export function showChanges(panel: SessionPanel, turn: number | null, path: string | null): SessionPanel {
  const tab: ChangesTab = { kind: "changes", turn, path };
  const index = panel.tabs.findIndex(({ kind }) => kind === "changes");
  if (index === -1) {
    return { isOpen: true, tabs: [...panel.tabs, tab], active: panel.tabs.length };
  }
  return { isOpen: true, tabs: panel.tabs.map((known, at) => (at === index ? tab : known)), active: index };
}

export function stopReviewing(panel: SessionPanel): SessionPanel {
  const tabs = panel.tabs.map((tab) => (tab.kind === "changes" ? ALL_CHANGES : tab));
  return { ...panel, isOpen: panel.isOpen && reviewedTurn(panel) === null, tabs };
}

export function addTerminal(panel: SessionPanel, { id, number }: Terminal): SessionPanel {
  const index = panel.tabs.findIndex((tab) => tab.kind === "terminal" && tab.id === id);
  if (index !== -1) {
    return { ...panel, isOpen: true, active: index };
  }
  return { isOpen: true, tabs: [...panel.tabs, { kind: "terminal", id, number }], active: panel.tabs.length };
}

export function pickTab(panel: SessionPanel, index: number): SessionPanel {
  return index === panel.active ? panel : { ...panel, active: index };
}

export function closeTab(panel: SessionPanel, index: number): SessionPanel {
  const tabs = panel.tabs.filter((_, at) => at !== index);
  if (tabs.length === 0) {
    return CLOSED_PANEL;
  }
  const active = index < panel.active ? panel.active - 1 : Math.min(panel.active, tabs.length - 1);
  return { ...panel, tabs, active };
}

export function dropTerminal(panel: SessionPanel, id: string): SessionPanel {
  const index = panel.tabs.findIndex((tab) => tab.kind === "terminal" && tab.id === id);
  return index === -1 ? panel : closeTab(panel, index);
}

export function keepTerminals(panel: SessionPanel, terminals: readonly Terminal[]): SessionPanel {
  const alive = new Set(terminals.map(({ id }) => id));
  const kept = panel.tabs
    .filter((tab) => tab.kind === "terminal" && !alive.has(tab.id))
    .reduce((next, tab) => dropTerminal(next, tabKey(tab)), panel);
  const shown = new Set(kept.tabs.map(tabKey));
  const added: TerminalTab[] = terminals
    .filter(({ id }) => !shown.has(id))
    .map(({ id, number }) => ({ kind: "terminal", id, number }));
  return added.length === 0 ? kept : { ...kept, tabs: [...kept.tabs, ...added] };
}

export function remember(
  sessions: Readonly<Record<string, SessionPanel>>,
  key: string,
  panel: SessionPanel,
): Readonly<Record<string, SessionPanel>> {
  const others = Object.entries(sessions).filter(([known]) => known !== key);
  return Object.fromEntries([...others.slice(-(REMEMBERED_SESSIONS - 1)), [key, panel]]);
}
