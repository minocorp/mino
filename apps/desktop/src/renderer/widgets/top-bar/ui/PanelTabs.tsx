import { cn } from "cn";
import {
  Bot,
  Diff,
  Files,
  Globe,
  type LucideIcon,
  Maximize2,
  MessageSquare,
  Minimize2,
  PanelRight,
  Plus,
  SquareTerminal,
  Terminal,
  X,
} from "lucide-react";
import type { InboxItem } from "@mino/client";
import type { PanelTab } from "@mino/state";

import { Badge } from "@mino/ui/components/badge";
import { ContextMenu, ContextMenuContent, ContextMenuTrigger } from "@mino/ui/components/context-menu";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@mino/ui/components/dropdown-menu";
import { canViewFiles, keyOf } from "@/entities/session";
import { closeTab, openPreview, openTerminal } from "@/features/panel-tabs";
import { bridgeSync } from "@/shared/api/bridge";
import { formatShortcut } from "@/shared/config/shortcuts";
import { runCommand } from "@/shared/model/commands";
import { setMenuOverPanel } from "@/shared/model/overlay";
import { minoStore, useMino } from "@/shared/model/store";
import { type Pane, showPane } from "@/shared/model/windowView";
import { IconButton } from "@/shared/ui/IconButton";

const TAB_ICONS: Record<PanelTab["kind"], LucideIcon> = {
  review: Diff,
  files: Files,
  terminal: Terminal,
  preview: Globe,
  subagent: Bot,
  output: SquareTerminal,
};

const TOGGLE_LABELS: Record<Pane, string> = { chat: "Show Panel", panel: "Back to Chat" };

export function PanelTabs({ item, width, pane }: { item: InboxItem; width: number | null; pane: Pane | null }) {
  const tabs = useMino((s) => s.panelTabs);
  const activeTabId = useMino((s) => s.activePanelTabId);
  const commentCount = useMino((s) => s.reviewComments[keyOf(item)]?.length ?? 0);
  const isMaximized = width === null;

  return (
    <div
      className={cn("flex h-full items-center gap-1 pl-2", isMaximized ? "min-w-0 flex-1" : "shrink-0")}
      style={{ width: width ?? undefined }}
    >
      <div className="app-no-drag no-scrollbar flex min-w-0 items-center gap-0.5 overflow-x-auto">
        {pane && <ChatTab title={item.session.title} isActive={pane === "chat"} />}
        {tabs.map((tab) => (
          <PanelTabButton
            key={tab.id}
            tab={tab}
            isActive={pane !== "chat" && tab.id === activeTabId}
            commentCount={tab.kind === "review" ? commentCount : 0}
            onClose={() => closeTab(item.host, tab)}
          />
        ))}
      </div>
      <AddTabMenu item={item} hasReviewTab={tabs.some((tab) => tab.kind === "review")} />
      <div className="app-no-drag ml-auto flex shrink-0 items-center gap-0.5">
        {!pane && (
          <IconButton
            label={isMaximized ? "Restore Panel" : "Maximize Panel"}
            data-testid="btn-maximize-panel"
            onClick={() => minoStore.getState().setPanelMaximized(!isMaximized)}
          >
            {isMaximized ? <Minimize2 /> : <Maximize2 />}
          </IconButton>
        )}
        <IconButton
          label={pane ? TOGGLE_LABELS[pane] : "Hide Panel"}
          keys={formatShortcut("toggle-panel", bridgeSync().platform)}
          data-testid="btn-close-panel"
          onClick={() => runCommand("toggle-panel")}
        >
          <PanelRight />
        </IconButton>
      </div>
    </div>
  );
}

function ChatTab({ title, isActive }: { title: string; isActive: boolean }) {
  return (
    <button
      type="button"
      title={title}
      data-testid="tab-chat"
      data-selected={isActive}
      aria-current={isActive}
      onClick={() => showPane("chat")}
      className="row h-7 shrink-0 gap-1.5 pr-3 pl-2 font-medium text-muted-foreground hover:text-foreground data-[selected=true]:text-foreground"
    >
      <MessageSquare className="size-3.5" />
      Chat
    </button>
  );
}

function AddTabMenu({ item, hasReviewTab }: { item: InboxItem; hasReviewTab: boolean }) {
  return (
    <div className="app-no-drag shrink-0">
      <DropdownMenu onOpenChange={setMenuOverPanel}>
        <DropdownMenuTrigger
          render={
            <IconButton label="New Tab" size="icon-xs" data-testid="btn-add-panel-tab">
              <Plus />
            </IconButton>
          }
        />
        <DropdownMenuContent className="w-44">
          <DropdownMenuItem disabled={hasReviewTab} onClick={() => minoStore.getState().focusDiffFile(null, null)}>
            <Diff />
            Changes
          </DropdownMenuItem>
          <DropdownMenuItem
            data-testid="menu-add-files"
            disabled={!canViewFiles(item)}
            onClick={() => minoStore.getState().openFilesTab()}
          >
            <Files />
            Files
          </DropdownMenuItem>
          <DropdownMenuItem
            data-testid="menu-add-terminal"
            disabled={item.isOffline}
            onClick={() => void openTerminal(item)}
          >
            <Terminal />
            Terminal
          </DropdownMenuItem>
          <DropdownMenuItem data-testid="menu-add-preview" onClick={openPreview}>
            <Globe />
            Browser Preview
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}

function PanelTabButton({
  tab,
  isActive,
  commentCount,
  onClose,
}: {
  tab: PanelTab;
  isActive: boolean;
  commentCount: number;
  onClose: () => void;
}) {
  const Icon = TAB_ICONS[tab.kind];
  return (
    <ContextMenu onOpenChange={setMenuOverPanel}>
      <ContextMenuTrigger
        render={
          <div
            data-testid={`panel-tab-${tab.id}`}
            data-selected={isActive}
            className="row group/tab relative h-7 shrink-0 rounded-md text-muted-foreground hover:text-foreground data-[selected=true]:text-foreground"
          >
            <button
              type="button"
              aria-current={isActive}
              onClick={() => {
                minoStore.getState().setActivePanelTab(tab.id);
                showPane("panel");
              }}
              className="flex h-full cursor-pointer items-center gap-1.5 rounded-md pr-3 pl-2 font-medium has-[>span]:pr-1.5"
            >
              <Icon className="size-3.5 group-hover/tab:invisible group-has-[[data-close]:focus-visible]/tab:invisible" />
              {tab.label}
              {commentCount > 0 && (
                <Badge className="h-4.5 bg-signal-fill px-1.5 text-signal-foreground tabular-nums">
                  {commentCount}
                </Badge>
              )}
            </button>
            <IconButton
              label={`Close ${tab.label}`}
              size="icon-xs"
              data-close
              data-testid={`close-tab-${tab.id}`}
              onClick={onClose}
              className="absolute left-2 size-4.5 opacity-0 after:absolute after:-inset-1 group-hover/tab:opacity-100 focus-visible:opacity-100"
            >
              <X />
            </IconButton>
          </div>
        }
      />
      <ContextMenuContent className="w-49">
        <DropdownMenuItem onClick={onClose}>{`Close ${tab.label}`}</DropdownMenuItem>
      </ContextMenuContent>
    </ContextMenu>
  );
}
