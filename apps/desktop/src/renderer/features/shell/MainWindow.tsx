import { useEffect, useLayoutEffect, useRef } from "react";
import { PANEL_WIDTH, SIDEBAR_WIDTH } from "@mino/state";

import { bridgeSync } from "@/client/bridge";
import { ResizeHandle } from "@/components/ResizeHandle";
import { ToastStack } from "@/components/ui/toast";
import { NewSessionScreen } from "@/features/new-session/NewSessionScreen";
import { Sidebar } from "@/features/sidebar/Sidebar";
import { SessionScreen } from "@/features/session/SessionScreen";
import { cn } from "@/lib/cn";
import { useActiveItem } from "@/state/activeItem";
import { minoStore, useMino } from "@/state/store";
import { useBaseTheme, useThemeName } from "@/state/theme";
import { Overlays } from "./Overlays";
import { SidePanel } from "./SidePanel";
import { TopBar } from "./TopBar";
import { useBridge, useFreshPullRequests, useSessionStream, useViewedSession } from "./useBridge";
import { usePanelWidth } from "./usePanelWidth";
import { useShortcuts } from "./useShortcuts";

function useAppliedTheme(isReady: boolean): void {
  const base = useBaseTheme();
  const name = useThemeName();

  useLayoutEffect(() => {
    document.documentElement.dataset.theme = name;
  }, [name]);

  useEffect(() => {
    if (isReady) void bridgeSync().setThemeBg(base);
  }, [base, isReady]);
}

function useNotificationPreferences(isReady: boolean): void {
  const question = useMino((s) => s.notifyOnQuestion);
  const failed = useMino((s) => s.notifyOnFailed);
  const finished = useMino((s) => s.notifyOnFinished);

  useEffect(() => {
    if (isReady) void bridgeSync().setNotificationPreferences({ question, failed, finished });
  }, [isReady, question, failed, finished]);
}

export function MainWindow() {
  const { isReady, isFullscreen } = useBridge();
  useSessionStream(isReady);
  useViewedSession(isReady);
  useFreshPullRequests(isReady);
  useShortcuts();
  useAppliedTheme(isReady);
  useNotificationPreferences(isReady);

  const item = useActiveItem();
  const isSidebarShown = useMino((s) => s.sidebarShown);
  const sidebarWidth = useMino((s) => s.sidebarWidth);
  const isPanelShown = useMino((s) => s.panelOpen) && item !== null;
  const isPanelMaximized = useMino((s) => s.panelMaximized) && isPanelShown;
  const contentRef = useRef<HTMLDivElement>(null);
  const panelWidth = usePanelWidth(contentRef);

  const { setSidebarWidth, setPanelWidth } = minoStore.getState();

  return (
    <div className="flex size-full flex-col overflow-hidden bg-sidebar text-foreground">
      <TopBar item={item} panelWidth={panelWidth} isFullscreen={isFullscreen} />
      <div className="flex min-h-0 flex-1">
        {isSidebarShown && (
          <>
            <Sidebar width={sidebarWidth} />
            <ResizeHandle
              label="Resize sidebar"
              width={sidebarWidth}
              limits={SIDEBAR_WIDTH}
              onResize={setSidebarWidth}
            />
          </>
        )}
        <main className={cn("min-w-0 flex-1 pr-2 pb-2", !isSidebarShown && "pl-2")}>
          <div
            ref={contentRef}
            className="relative flex h-full overflow-hidden rounded-lg border border-border bg-background"
          >
            {!isPanelMaximized && (
              <section className="flex h-full min-w-0 flex-1 flex-col">
                {item ? <SessionScreen item={item} /> : <NewSessionScreen />}
              </section>
            )}
            {isPanelShown && !isPanelMaximized && (
              <ResizeHandle
                label="Resize panel"
                width={panelWidth}
                limits={PANEL_WIDTH}
                isInverted
                hasLine
                onResize={setPanelWidth}
              />
            )}
            {isPanelShown && <SidePanel item={item} width={isPanelMaximized ? null : panelWidth} />}
            <ToastStack rightInset={isPanelShown && !isPanelMaximized ? panelWidth : 0} />
          </div>
        </main>
      </div>
      <Overlays />
    </div>
  );
}
