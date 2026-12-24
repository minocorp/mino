import { create } from "zustand";
import { useShallow } from "zustand/react/shallow";

import { bridgeSync } from "@/shared/api/bridge";
import { fitsBothPanes, type Layout, layoutFor } from "@/shared/lib/windowLayout";
import { minoStore, useMino } from "./store";

export type Pane = "chat" | "panel";

interface WindowView {
  windowWidth: number;
  zoom: number;
  pane: Pane;
  isSidebarFloating: boolean;
}

type Mino = ReturnType<typeof minoStore.getState>;

const useView = create<WindowView>(() => ({ ...measure(), pane: "chat", isSidebarFloating: false }));

function measure() {
  return { windowWidth: window.innerWidth, zoom: bridgeSync().zoomFactor() };
}

function layoutOf(state: Mino, windowWidth: number): Layout {
  return layoutFor({
    windowWidth,
    isSidebarShown: state.sidebarShown,
    sidebarWidth: state.sidebarWidth,
    isPanelOpen: state.panelOpen,
    isPanelMaximized: state.panelMaximized,
    panelWidth: state.panelWidth,
  });
}

function readLayout(): Layout {
  return layoutOf(minoStore.getState(), useView.getState().windowWidth);
}

function dockFloatingSidebar(): void {
  if (useView.getState().isSidebarFloating && readLayout().canDockSidebar) closeFloatingSidebar();
}

function isPanelAsked(state: Mino, previous: Mino): boolean {
  if (!state.panelOpen || state.panelTabs.length < previous.panelTabs.length) return false;
  const activeTab = ({ panelTabs, activePanelTabId }: Mino) => panelTabs.find(({ id }) => id === activePanelTabId);
  return !previous.panelOpen || activeTab(state) !== activeTab(previous);
}

window.addEventListener("resize", () => {
  useView.setState(measure());
  dockFloatingSidebar();
});

minoStore.subscribe((state, previous) => {
  if (state.route !== previous.route) returnToChat();
  else if (!fitsBothPanes(useView.getState().windowWidth) && isPanelAsked(state, previous)) showPane("panel");
  dockFloatingSidebar();
});

export function showPane(pane: Pane): void {
  if (useView.getState().pane !== pane) useView.setState({ pane });
}

export function returnToChat(): void {
  useView.setState({ pane: "chat", isSidebarFloating: false });
}

export function togglePanel(): void {
  const { route, panelOpen, setPanelOpen } = minoStore.getState();
  if (route.kind !== "session") return;
  if (readLayout().isSinglePane) showPane(useView.getState().pane === "chat" ? "panel" : "chat");
  else setPanelOpen(!panelOpen);
}

export function showSidebar(): void {
  minoStore.getState().setSidebarShown(true);
  if (!readLayout().canDockSidebar) useView.setState({ isSidebarFloating: true });
}

export function toggleSidebar(): void {
  const { sidebarShown, setSidebarShown } = minoStore.getState();
  if (readLayout().canDockSidebar) setSidebarShown(!sidebarShown);
  else useView.setState(({ isSidebarFloating }) => ({ isSidebarFloating: !isSidebarFloating }));
}

export function closeFloatingSidebar(): void {
  useView.setState({ isSidebarFloating: false });
}

export function useWindowLayout() {
  const { windowWidth, zoom, pane, isSidebarFloating } = useView();
  const isPanelOpen = useMino((s) => s.panelOpen);
  const isPanelMaximized = useMino((s) => s.panelMaximized) && isPanelOpen;
  const layout = useMino(useShallow((s) => layoutOf(s, windowWidth)));
  const isChatVisible = layout.isSinglePane ? pane === "chat" : !isPanelMaximized;
  return {
    ...layout,
    zoom,
    pane,
    isSidebarFloating,
    isSidebarVisible: layout.dockedSidebarWidth !== null || isSidebarFloating,
    isChatVisible,
    isPanelVisible: isPanelOpen && (!layout.isSinglePane || pane === "panel"),
  };
}
