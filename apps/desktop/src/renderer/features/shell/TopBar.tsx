import { ChevronLeft, ChevronRight, MoreHorizontal, PanelLeft, PanelRight, Search } from "lucide-react";
import { useState } from "react";
import type { InboxItem } from "@mino/client";

import { keyOf, renameSession } from "@/actions/sessions";
import { bridgeSync } from "@/client/bridge";
import { runCommand } from "@/commands/commands";
import { SHORTCUTS } from "@/commands/shortcuts";
import { IconButton } from "@/components/ui/button";
import { Menu } from "@/components/ui/menu";
import { SessionMenuItems } from "@/features/session/SessionMenuItems";
import { TitleField } from "@/features/session/TitleField";
import { useMino } from "@/state/store";
import { PanelTabs } from "./PanelTabs";

const TRAFFIC_LIGHTS_WIDTH = 86;
const EDGE_PADDING = 12;

export function TopBar({
  item,
  panelWidth,
  isFullscreen,
}: {
  item: InboxItem | null;
  panelWidth: number;
  isFullscreen: boolean;
}) {
  const isPanelOpen = useMino((s) => s.panelOpen);
  const isMaximized = useMino((s) => s.panelMaximized) && isPanelOpen;

  return (
    <header data-testid="top-bar" className="app-drag flex h-10 shrink-0 items-center bg-sidebar">
      <WindowControls isFullscreen={isFullscreen} />
      <div className="flex h-full min-w-0 flex-1 items-center pr-2">
        {item ? (
          <>
            {!isMaximized && <SessionTitleBar key={keyOf(item)} item={item} isPanelOpen={isPanelOpen} />}
            {isPanelOpen && <PanelTabs item={item} width={isMaximized ? null : panelWidth} />}
          </>
        ) : (
          <span className="truncate px-3 text-muted-foreground">New Session</span>
        )}
      </div>
    </header>
  );
}

function WindowControls({ isFullscreen }: { isFullscreen: boolean }) {
  const isSidebarShown = useMino((s) => s.sidebarShown);
  const sidebarWidth = useMino((s) => s.sidebarWidth);
  const canGoBack = useMino((s) => s.historyIndex > 0);
  const canGoForward = useMino((s) => s.historyIndex < s.history.length - 1);
  const hasTrafficLights = bridgeSync().platform === "darwin" && !isFullscreen;

  return (
    <div
      className="flex h-full shrink-0 items-center pr-2"
      style={{
        width: isSidebarShown ? sidebarWidth : undefined,
        paddingLeft: hasTrafficLights ? TRAFFIC_LIGHTS_WIDTH : EDGE_PADDING,
      }}
    >
      <div className="app-no-drag flex items-center gap-0.5">
        <IconButton
          label={isSidebarShown ? "Hide Sidebar" : "Show Sidebar"}
          keys={SHORTCUTS["toggle-sidebar"]}
          onClick={() => runCommand("toggle-sidebar")}
        >
          <PanelLeft />
        </IconButton>
        <IconButton
          label="Back"
          keys={SHORTCUTS["nav-back"]}
          disabled={!canGoBack}
          onClick={() => runCommand("nav-back")}
        >
          <ChevronLeft />
        </IconButton>
        <IconButton
          label="Forward"
          keys={SHORTCUTS["nav-forward"]}
          disabled={!canGoForward}
          onClick={() => runCommand("nav-forward")}
        >
          <ChevronRight />
        </IconButton>
        <IconButton
          label="Search"
          keys={SHORTCUTS["open-search"]}
          data-testid="btn-open-cmdk"
          onClick={() => runCommand("open-search")}
        >
          <Search />
        </IconButton>
      </div>
    </div>
  );
}

function SessionTitleBar({ item, isPanelOpen }: { item: InboxItem; isPanelOpen: boolean }) {
  return (
    <div className="flex h-full min-w-0 flex-1 items-center justify-between gap-2 pl-3">
      <div className="app-no-drag flex min-w-0 items-center">
        {item.project && (
          <>
            <span className="shrink-0 text-muted-foreground">{item.project}</span>
            <span className="shrink-0 pl-1.5 text-subtle-foreground">/</span>
          </>
        )}
        <SessionTitle item={item} />
      </div>
      <div className="app-no-drag flex shrink-0 items-center gap-0.5">
        <Menu
          align="end"
          className="w-49"
          trigger={
            <IconButton label="Session menu">
              <MoreHorizontal />
            </IconButton>
          }
        >
          <SessionMenuItems item={item} />
        </Menu>
        {!isPanelOpen && (
          <IconButton
            label="Show Panel"
            keys={SHORTCUTS["toggle-panel"]}
            data-testid="btn-open-panel"
            onClick={() => runCommand("toggle-panel")}
          >
            <PanelRight />
          </IconButton>
        )}
      </div>
    </div>
  );
}

function SessionTitle({ item }: { item: InboxItem }) {
  const [isEditing, setIsEditing] = useState(false);

  if (isEditing) {
    const finish = (title: string) => {
      setIsEditing(false);
      void renameSession(item, title);
    };
    return (
      <div className="w-70 max-w-full">
        <TitleField title={item.session.title} onDone={finish} />
      </div>
    );
  }

  return (
    <button
      type="button"
      title="Rename session"
      disabled={item.isOffline}
      onClick={() => setIsEditing(true)}
      className="row h-6 min-w-0 px-1.5 font-medium disabled:opacity-100"
    >
      <span className="truncate">{item.session.title}</span>
    </button>
  );
}
