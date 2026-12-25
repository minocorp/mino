import { CircleAlert, MessageCircleQuestion, ChevronLeft, ChevronRight, MoreHorizontal, PanelLeft, PanelRight, Search } from "lucide-react";
import { useState } from "react";
import type { InboxItem } from "@mino/client";

import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from "@mino/ui/components/dropdown-menu";
import { keyOf, renameSession, TitleField } from "@/entities/session";
import { SessionMenuItems } from "@/features/session-menu";
import { bridgeSync } from "@/shared/api/bridge";
import { formatShortcut } from "@/shared/config/shortcuts";
import { runCommand } from "@/shared/model/commands";
import { useMino } from "@/shared/model/store";
import { useWindowLayout } from "@/shared/model/windowView";
import { IconButton } from "@/shared/ui/IconButton";
import { PanelTabs } from "./PanelTabs";

const TRAFFIC_LIGHTS_WIDTH = 86;
const EDGE_PADDING = 12;

export function TopBar({
  item,
  isFullscreen,
}: {
  item: InboxItem | null;
  isFullscreen: boolean;
}) {
  const { isSinglePane, pane, panelWidth } = useWindowLayout();
  const isPanelOpen = useMino((s) => s.panelOpen);
  const isMaximized = useMino((s) => s.panelMaximized) && isPanelOpen;
  const hasTitle = !isMaximized && !isSinglePane;

  return (
    <header data-testid="top-bar" className="app-drag flex h-10 shrink-0 items-center bg-sidebar">
      <WindowControls isFullscreen={isFullscreen} />
      <div className="flex h-full min-w-0 flex-1 items-center pr-2">
        {item ? (
          <>
            {hasTitle && <SessionTitleBar key={keyOf(item)} item={item} isPanelOpen={isPanelOpen} />}
            {isPanelOpen && (
              <PanelTabs item={item} width={hasTitle ? panelWidth : null} pane={isSinglePane ? pane : null} />
            )}
          </>
        ) : (
          <span className="truncate px-3 text-muted-foreground">New Session</span>
        )}
      </div>
    </header>
  );
}

function WindowControls({ isFullscreen }: { isFullscreen: boolean }) {
  const { dockedSidebarWidth, isSidebarVisible, zoom } = useWindowLayout();
  const canGoBack = useMino((s) => s.historyIndex > 0);
  const canGoForward = useMino((s) => s.historyIndex < s.history.length - 1);
  const { platform } = bridgeSync();
  const hasTrafficLights = platform === "darwin" && !isFullscreen;

  return (
    <div
      className="flex h-full shrink-0 items-center pr-2"
      style={{
        width: dockedSidebarWidth ?? undefined,
        paddingLeft: hasTrafficLights ? TRAFFIC_LIGHTS_WIDTH / zoom : EDGE_PADDING,
      }}
    >
      <div className="app-no-drag flex items-center gap-0.5">
        <IconButton
          label={isSidebarVisible ? "Hide Sidebar" : "Show Sidebar"}
          keys={formatShortcut("toggle-sidebar", platform)}
          onClick={() => runCommand("toggle-sidebar")}
        >
          <PanelLeft />
        </IconButton>
        <IconButton
          label="Back"
          className="max-[35rem]:hidden"
          keys={formatShortcut("nav-back", platform)}
          disabled={!canGoBack}
          onClick={() => runCommand("nav-back")}
        >
          <ChevronLeft />
        </IconButton>
        <IconButton
          label="Forward"
          className="max-[35rem]:hidden"
          keys={formatShortcut("nav-forward", platform)}
          disabled={!canGoForward}
          onClick={() => runCommand("nav-forward")}
        >
          <ChevronRight />
        </IconButton>
        <IconButton
          label="Search"
          keys={formatShortcut("open-search", platform)}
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
        <StatusChip item={item} />
      </div>
      <div className="app-no-drag flex shrink-0 items-center gap-0.5">
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <IconButton label="Session menu">
                <MoreHorizontal />
              </IconButton>
            }
          />
          <DropdownMenuContent align="end" className="w-49">
            <SessionMenuItems item={item} />
          </DropdownMenuContent>
        </DropdownMenu>
        {!isPanelOpen && (
          <IconButton
            label="Show Panel"
            keys={formatShortcut("toggle-panel", bridgeSync().platform)}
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

const CHIPS = {
  question: { label: "Needs you", tone: "bg-warning/14", icon: MessageCircleQuestion, color: "text-warning" },
  failed: { label: "Failed", tone: "bg-destructive/12", icon: CircleAlert, color: "text-destructive" },
} as const;

function StatusChip({ item: { isOffline, session } }: { item: InboxItem }) {
  if (isOffline || session.status === "idle" || session.status === "working") return null;
  const { label, tone, icon: Icon, color } = CHIPS[session.status];
  return (
    <span className={`ml-1.5 flex h-5 shrink-0 items-center gap-1 rounded-sm px-1.5 text-xs font-semibold ${tone}`}>
      <Icon className={`size-3 ${color}`} />
      {label}
    </span>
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
      <div className="flex min-w-0 font-semibold">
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
      className="row h-6 min-w-0 px-1.5 text-sm font-semibold disabled:opacity-100"
    >
      <span className="truncate">{item.session.title}</span>
    </button>
  );
}
