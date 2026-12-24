import { cn } from "cn";
import { useEffect, useLayoutEffect } from "react";
import { PANEL_WIDTH, SIDEBAR_WIDTH } from "@mino/state";

import { useActiveItem } from "@/entities/session";
import { NewSessionScreen } from "@/pages/new-session";
import { SessionScreen } from "@/pages/session";
import { bridgeSync } from "@/shared/api/bridge";
import { minoStore, useMino } from "@/shared/model/store";
import { useBaseTheme, useThemeName } from "@/shared/model/theme";
import { showPane, useWindowLayout } from "@/shared/model/windowView";
import { ResizeHandle } from "@/shared/ui/ResizeHandle";
import { ToastStack } from "@/shared/ui/ToastStack";
import { SidePanel } from "@/widgets/side-panel";
import { Sidebar } from "@/widgets/sidebar";
import { TopBar } from "@/widgets/top-bar";
import { SubagentPane } from "@/widgets/transcript";
import { useBridge, useFreshPullRequests, useSessionStream, useReportedView } from "../model/useBridge";
import { useFocusRing } from "../model/useFocusRing";
import { useShortcuts } from "../model/useShortcuts";
import { FloatingSidebar } from "./FloatingSidebar";
import { Overlays } from "./Overlays";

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
  useReportedView(isReady);
  useFreshPullRequests(isReady);
  useShortcuts();
  useFocusRing();
  useAppliedTheme(isReady);
  useNotificationPreferences(isReady);

  const item = useActiveItem();
  const layout = useWindowLayout();
  const { dockedSidebarWidth, maxSidebarWidth, panelWidth } = layout;
  const isChatVisible = layout.isChatVisible || item === null;
  const isPanelVisible = layout.isPanelVisible && item !== null;
  const areBothVisible = isChatVisible && isPanelVisible;

  const { setSidebarWidth, setPanelWidth } = minoStore.getState();

  return (
    <div className="flex size-full flex-col overflow-hidden bg-sidebar text-foreground">
      <TopBar item={item} isFullscreen={isFullscreen} />
      <div className="relative flex min-h-0 flex-1">
        {dockedSidebarWidth !== null && (
          <>
            <Sidebar width={dockedSidebarWidth} />
            <ResizeHandle
              label="Resize sidebar"
              width={dockedSidebarWidth}
              limits={{ ...SIDEBAR_WIDTH, max: maxSidebarWidth }}
              onResize={(width) => setSidebarWidth(Math.min(width, maxSidebarWidth))}
            />
          </>
        )}
        <main className={cn("min-w-0 flex-1 pr-2 pb-2", dockedSidebarWidth === null && "pl-2")}>
          <div className="relative flex h-full overflow-hidden rounded-lg bg-background">
            {isChatVisible && (
              <section
                onPointerDownCapture={() => showPane("chat")}
                onFocusCapture={() => showPane("chat")}
                className="flex h-full min-w-0 flex-1 flex-col"
              >
                {item ? <SessionScreen item={item} /> : <NewSessionScreen />}
              </section>
            )}
            {areBothVisible && (
              <ResizeHandle
                label="Resize panel"
                width={panelWidth}
                limits={PANEL_WIDTH}
                isInverted
                hasLine
                onResize={setPanelWidth}
              />
            )}
            {isPanelVisible && (
              <div
                onPointerDownCapture={() => showPane("panel")}
                onFocusCapture={() => showPane("panel")}
                className="contents"
              >
                <SidePanel
                  item={item}
                  width={areBothVisible ? panelWidth : null}
                  renderSubagent={(subagentId) => <SubagentPane item={item} subagentId={subagentId} />}
                />
              </div>
            )}
            <ToastStack rightInset={areBothVisible ? panelWidth : 0} />
          </div>
        </main>
        {layout.isSidebarFloating && <FloatingSidebar />}
      </div>
      <Overlays />
    </div>
  );
}
