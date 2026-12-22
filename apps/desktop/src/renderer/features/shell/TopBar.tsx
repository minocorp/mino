import {
  ChevronLeft,
  ChevronRight,
  Diff,
  Globe,
  Maximize2,
  Minimize2,
  MoreHorizontal,
  PanelLeft,
  PanelRight,
  Plus,
  Search,
  Terminal,
  X,
} from "lucide-react";
import { useEffect, useState } from "react";
import type { InboxItem } from "@mino/client";
import type { PanelTab } from "@mino/state";
import { sessionKey } from "@mino/state";

import { bridgeSync } from "../../client/bridge";
import { cn } from "../../lib/utils";
import { minoStore, useMino } from "../../state/useStore";
import { IconButton } from "../../components/ui/button";
import { ContextMenuPortal, useContextMenu } from "../../components/ui/context-menu";
import { MenuItem, Popover } from "../../components/ui/popover";
import { SessionMenuContent, TitleField } from "../sidebar/Sidebar";

export function TopBar({
  sidebarWidth,
  sidebarShown,
  panelWidth,
  isFullscreen,
  activeItem,
  onToggleSidebar,
  onOpenSearch,
  onOpenTerminalTab,
  onOpenPreviewTab,
  onShowAllChanges,
  onCloseTab,
  onRequestDelete,
  onCrossModelReview,
  onToast,
}: {
  sidebarWidth: number;
  sidebarShown: boolean;
  panelWidth: number;
  isFullscreen: boolean;
  activeItem: InboxItem | null;
  onToggleSidebar: () => void;
  onOpenSearch: () => void;
  onOpenTerminalTab: () => void;
  onOpenPreviewTab: () => void;
  onShowAllChanges: () => void;
  onCloseTab: (tabId: string) => void;
  onRequestDelete: (item: InboxItem) => void;
  onCrossModelReview: (item: InboxItem) => void;
  onToast: (title: string, detail?: string, tone?: "default" | "error") => void;
}) {
  const historyIndex = useMino((s) => s.historyIndex);
  const historyLen = useMino((s) => s.history.length);
  const panelOpen = useMino((s) => s.panelOpen);
  const panelMaximized = useMino((s) => s.panelMaximized);
  const panelTabs = useMino((s) => s.panelTabs);
  const activePanelTabId = useMino((s) => s.activePanelTabId);
  const sKey = activeItem ? sessionKey(activeItem.host, activeItem.session.id) : "";
  const reviewCount = useMino((s) => (sKey ? (s.reviewComments[sKey]?.length ?? 0) : 0));

  const [editingTitle, setEditingTitle] = useState(false);
  const [sessionMenuOpen, setSessionMenuOpen] = useState(false);
  const [addTabOpen, setAddTabOpen] = useState(false);

  useEffect(() => {
    setEditingTitle(false);
  }, [sKey]);

  const isMac = bridgeSync().platform === "darwin";
  const lightsClearance = isMac && !isFullscreen ? 86 : 12;
  const hasChangesTab = panelTabs.some((t) => t.kind === "review");
  const isSession = activeItem !== null;
  const showPanelChrome = isSession && panelOpen;
  const isMaximized = showPanelChrome && panelMaximized;

  const commitTitle = async (nextTitle: string) => {
    setEditingTitle(false);
    const trimmed = nextTitle.trim();
    if (!activeItem || !trimmed || trimmed === activeItem.session.title) return;
    try {
      await bridgeSync().rpc(activeItem.host, "sessions/rename", { id: activeItem.session.id, title: trimmed });
    } catch (err) {
      onToast(String(err), undefined, "error");
    }
  };

  return (
    <header
      data-testid="top-bar"
      className="h-[40px] shrink-0 flex items-center bg-sidebar text-[14px] leading-[20px] app-drag"
    >
      {/* Left Slot: Traffic light clearance + Sidebar/Back/Forward/Search */}
      <div
        className="h-full shrink-0 flex items-center pr-2"
        style={{
          width: sidebarShown ? sidebarWidth : undefined,
          paddingLeft: lightsClearance,
        }}
      >
        <div className="flex items-center gap-[2px] app-no-drag">
          <IconButton label={sidebarShown ? "Hide Sidebar (⌘B)" : "Show Sidebar (⌘B)"} onClick={onToggleSidebar}>
            <PanelLeft size={13.5} />
          </IconButton>
          <IconButton label="Back (⌘[)" disabled={historyIndex <= 0} onClick={() => minoStore.getState().goBack()}>
            <ChevronLeft size={14} />
          </IconButton>
          <IconButton
            label="Forward (⌘])"
            disabled={historyIndex >= historyLen - 1}
            onClick={() => minoStore.getState().goForward()}
          >
            <ChevronRight size={14} />
          </IconButton>
          <IconButton label="Search Sessions (⌘K)" onClick={onOpenSearch} data-testid="btn-open-cmdk">
            <Search size={13} />
          </IconButton>
        </div>
      </div>

      {/* Center Content Slot */}
      <div className="flex-1 min-w-0 h-full flex items-center pr-2">
        {!isSession ? (
          <div className="flex-1 h-full px-3 flex items-center">
            <span className="text-muted-foreground truncate">New Session</span>
          </div>
        ) : (
          <>
            {!isMaximized && (
              <div className="flex-1 min-w-0 h-full px-3 flex items-center gap-[6px]">
                <div className="flex items-center gap-[6px] min-w-0 app-no-drag">
                  {activeItem.project && (
                    <>
                      <span className="text-muted-foreground truncate shrink-0">{activeItem.project}</span>
                      <span className="text-muted-foreground/45 shrink-0">/</span>
                    </>
                  )}
                  {editingTitle ? (
                    <div className="w-[280px] max-w-full">
                      <TitleField title={activeItem.session.title} onDone={(t) => void commitTitle(t)} />
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={activeItem.isOffline}
                      onClick={() => setEditingTitle(true)}
                      title="Rename Session"
                      className="px-[5px] py-[2px] rounded-sm font-medium text-foreground truncate transition-colors duration-100 hover:bg-accent/60 active:bg-accent disabled:pointer-events-none cursor-pointer"
                    >
                      {activeItem.session.title}
                    </button>
                  )}
                </div>

                <div className="flex-1 min-w-2" />

                <div className="flex items-center gap-[2px] shrink-0 app-no-drag">
                  <Popover
                    open={sessionMenuOpen}
                    onOpenChange={setSessionMenuOpen}
                    align="end"
                    trigger={
                      <IconButton label="Session menu" isActive={sessionMenuOpen}>
                        <MoreHorizontal size={13.5} />
                      </IconButton>
                    }
                  >
                    <div className="w-[188px] flex flex-col gap-[1px]">
                      <SessionMenuContent
                        item={activeItem}
                        onClose={() => setSessionMenuOpen(false)}
                        onRequestDelete={onRequestDelete}
                        onCrossModelReview={onCrossModelReview}
                        onToast={onToast}
                      />
                    </div>
                  </Popover>

                  {!showPanelChrome && (
                    <IconButton
                      label="Show Panel (⌘J)"
                      data-testid="btn-open-panel"
                      onClick={() => minoStore.getState().setPanelOpen(true)}
                    >
                      <PanelRight size={13.5} />
                    </IconButton>
                  )}
                </div>
              </div>
            )}

            {/* Right Panel Tabs Slot */}
            {showPanelChrome && (
              <div
                className="h-full shrink-0 flex items-center gap-1 pl-2 pr-1"
                style={{
                  width: isMaximized ? undefined : panelWidth,
                  flex: isMaximized ? "1 1 0%" : "0 0 auto",
                }}
              >
                <div className="flex items-center gap-[2px] min-w-0 overflow-x-auto mino-scroll-none app-no-drag">
                  {panelTabs.map((tab) => (
                    <PanelTabButton
                      key={tab.id}
                      tab={tab}
                      isActive={activePanelTabId === tab.id}
                      reviewCount={tab.kind === "review" ? reviewCount : 0}
                      onPick={() => minoStore.getState().setActivePanelTab(tab.id)}
                      onClose={() => onCloseTab(tab.id)}
                    />
                  ))}
                </div>

                <div className="app-no-drag shrink-0">
                  <Popover
                    open={addTabOpen}
                    onOpenChange={setAddTabOpen}
                    align="start"
                    trigger={
                      <IconButton label="New Tab" side={24} isActive={addTabOpen} data-testid="btn-add-panel-tab">
                        <Plus size={12.5} />
                      </IconButton>
                    }
                  >
                    <div className="w-[168px] flex flex-col gap-[1px]">
                      <MenuItem
                        title="Changes"
                        icon={<Diff size={12} className="text-muted-foreground" />}
                        disabled={hasChangesTab}
                        onClick={() => {
                          setAddTabOpen(false);
                          onShowAllChanges();
                        }}
                      />
                      <MenuItem
                        title="New Terminal"
                        testId="menu-add-terminal"
                        icon={<Terminal size={12} className="text-muted-foreground" />}
                        disabled={activeItem.isOffline}
                        onClick={() => {
                          setAddTabOpen(false);
                          onOpenTerminalTab();
                        }}
                      />
                      <MenuItem
                        title="Browser Preview"
                        testId="menu-add-preview"
                        icon={<Globe size={12} className="text-muted-foreground" />}
                        onClick={() => {
                          setAddTabOpen(false);
                          onOpenPreviewTab();
                        }}
                      />
                    </div>
                  </Popover>
                </div>

                <div className="flex-1 min-w-0" />

                <div className="flex items-center gap-[2px] shrink-0 app-no-drag">
                  <IconButton
                    label={isMaximized ? "Restore Panel" : "Maximize Panel"}
                    data-testid="btn-maximize-panel"
                    onClick={() => minoStore.getState().setPanelMaximized(!panelMaximized)}
                  >
                    {isMaximized ? <Minimize2 size={13} /> : <Maximize2 size={13} />}
                  </IconButton>
                  <IconButton
                    label="Hide Panel (⌘J)"
                    data-testid="btn-close-panel"
                    onClick={() => minoStore.getState().setPanelOpen(false)}
                  >
                    <PanelRight size={13.5} />
                  </IconButton>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </header>
  );
}

function PanelTabButton({
  tab,
  isActive,
  reviewCount,
  onPick,
  onClose,
}: {
  tab: PanelTab;
  isActive: boolean;
  reviewCount: number;
  onPick: () => void;
  onClose: () => void;
}) {
  const ctx = useContextMenu();
  const icon =
    tab.kind === "review" ? (
      <Diff size={12} />
    ) : tab.kind === "terminal" ? (
      <Terminal size={12} />
    ) : (
      <Globe size={12} />
    );

  return (
    <>
      <div
        data-testid={`panel-tab-${tab.id}`}
        onContextMenu={ctx.onContextMenu}
        className={cn(
          "group/tab h-[28px] rounded-md flex items-center gap-[2px] shrink-0 transition-colors duration-100",
          isActive
            ? "bg-sidebar-accent text-foreground"
            : "text-muted-foreground hover:bg-sidebar-accent/55 hover:text-foreground",
        )}
      >
        <button
          type="button"
          onClick={onPick}
          className="h-full pl-2 pr-[2px] flex items-center gap-[6px] cursor-pointer"
        >
          {icon}
          <span className={cn("text-[13px] truncate", isActive && "font-medium")}>{tab.label}</span>
          {reviewCount > 0 && (
            <span className="mino-mono text-[10px] px-1.5 rounded-full bg-primary text-primary-foreground">
              {reviewCount}
            </span>
          )}
        </button>
        <IconButton
          label={`Close ${tab.label}`}
          side={18}
          data-testid={`close-tab-${tab.id}`}
          onClick={(e) => {
            e.stopPropagation();
            onClose();
          }}
          className={cn(
            "mr-[3px] transition-opacity duration-100",
            isActive ? "opacity-100" : "opacity-0 group-hover/tab:opacity-100",
          )}
        >
          <X size={10} />
        </IconButton>
      </div>

      <ContextMenuPortal pos={ctx.pos} onClose={ctx.close}>
        <MenuItem
          title={`Close ${tab.label}`}
          onClick={() => {
            ctx.close();
            onClose();
          }}
        />
      </ContextMenuPortal>
    </>
  );
}
