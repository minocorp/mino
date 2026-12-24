import { PANEL_WIDTH, SIDEBAR_WIDTH } from "@mino/state";

export const MIN_CHAT_WIDTH = 380;
const HANDLE = 1;
const EDGE = 9;
const MIN_BOTH_PANES = MIN_CHAT_WIDTH + HANDLE + PANEL_WIDTH.min;
const MAX_PANEL_SHARE = 0.7;

export interface LayoutInput {
  windowWidth: number;
  isSidebarShown: boolean;
  sidebarWidth: number;
  isPanelOpen: boolean;
  isPanelMaximized: boolean;
  panelWidth: number;
}

export interface Layout {
  canDockSidebar: boolean;
  dockedSidebarWidth: number | null;
  maxSidebarWidth: number;
  isSinglePane: boolean;
  panelWidth: number;
}

export function fitsBothPanes(windowWidth: number): boolean {
  return windowWidth - 2 * EDGE >= MIN_BOTH_PANES;
}

export function layoutFor(input: LayoutInput): Layout {
  const { windowWidth, isPanelOpen, isPanelMaximized } = input;
  const panesWidth = isPanelOpen && !isPanelMaximized ? MIN_BOTH_PANES : MIN_CHAT_WIDTH;
  const maxSidebarWidth = Math.min(SIDEBAR_WIDTH.max, windowWidth - HANDLE - EDGE - panesWidth);
  const isSinglePane = isPanelOpen && !fitsBothPanes(windowWidth);
  const canDockSidebar = !isSinglePane && maxSidebarWidth >= SIDEBAR_WIDTH.min;
  const dockedSidebarWidth =
    canDockSidebar && input.isSidebarShown ? Math.min(input.sidebarWidth, maxSidebarWidth) : null;

  const contentWidth = windowWidth - EDGE - (dockedSidebarWidth === null ? EDGE : dockedSidebarWidth + HANDLE);
  const widestPanel = Math.min(contentWidth * MAX_PANEL_SHARE, contentWidth - HANDLE - MIN_CHAT_WIDTH);
  const panelWidth = Math.floor(Math.max(PANEL_WIDTH.min, Math.min(input.panelWidth, widestPanel)));
  return { canDockSidebar, dockedSidebarWidth, maxSidebarWidth, isSinglePane, panelWidth };
}
