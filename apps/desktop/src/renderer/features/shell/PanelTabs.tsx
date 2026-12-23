import {
  Bot,
  Diff,
  Files,
  Globe,
  type LucideIcon,
  Maximize2,
  Minimize2,
  PanelRight,
  Plus,
  Terminal,
  X,
} from "lucide-react";
import type { InboxItem } from "@mino/client";
import type { PanelTab } from "@mino/state";

import { closeTab, openPreview, openTerminal } from "@/actions/panel";
import { keyOf } from "@/actions/sessions";
import { runCommand } from "@/commands/commands";
import { SHORTCUTS } from "@/commands/shortcuts";
import { Badge } from "@/components/ui/badge";
import { IconButton } from "@/components/ui/button";
import { ContextMenu, Menu, MenuItem } from "@/components/ui/menu";
import { cn } from "@/lib/cn";
import { canViewFiles } from "@/state/activeItem";
import { setMenuOverPanel } from "@/state/overlay";
import { minoStore, useMino } from "@/state/store";

const TAB_ICONS: Record<PanelTab["kind"], LucideIcon> = {
  review: Diff,
  files: Files,
  terminal: Terminal,
  preview: Globe,
  subagent: Bot,
};

export function PanelTabs({ item, width }: { item: InboxItem; width: number | null }) {
  const tabs = useMino((s) => s.panelTabs);
  const activeTabId = useMino((s) => s.activePanelTabId);
  const commentCount = useMino((s) => s.reviewComments[keyOf(item)]?.length ?? 0);
  const isMaximized = width === null;

  return (
    <div
      className={cn("flex h-full items-center gap-1 pl-2", isMaximized ? "min-w-0 flex-1" : "shrink-0")}
      style={{ width: width ?? undefined }}
    >
      <div className="app-no-drag mino-scroll-none flex min-w-0 items-center gap-0.5 overflow-x-auto">
        {tabs.map((tab) => (
          <PanelTabButton
            key={tab.id}
            tab={tab}
            isActive={tab.id === activeTabId}
            commentCount={tab.kind === "review" ? commentCount : 0}
            onClose={() => closeTab(item.host, tab)}
          />
        ))}
      </div>
      <AddTabMenu item={item} hasReviewTab={tabs.some((tab) => tab.kind === "review")} />
      <div className="app-no-drag ml-auto flex shrink-0 items-center gap-0.5">
        <IconButton
          label={isMaximized ? "Restore Panel" : "Maximize Panel"}
          data-testid="btn-maximize-panel"
          onClick={() => minoStore.getState().setPanelMaximized(!isMaximized)}
        >
          {isMaximized ? <Minimize2 /> : <Maximize2 />}
        </IconButton>
        <IconButton
          label="Hide Panel"
          keys={SHORTCUTS["toggle-panel"]}
          data-testid="btn-close-panel"
          onClick={() => runCommand("toggle-panel")}
        >
          <PanelRight />
        </IconButton>
      </div>
    </div>
  );
}

function AddTabMenu({ item, hasReviewTab }: { item: InboxItem; hasReviewTab: boolean }) {
  return (
    <div className="app-no-drag shrink-0">
      <Menu
        className="w-44"
        onOpenChange={setMenuOverPanel}
        trigger={
          <IconButton label="New Tab" size="sm" data-testid="btn-add-panel-tab">
            <Plus />
          </IconButton>
        }
      >
        <MenuItem
          title="Changes"
          icon={<Diff />}
          disabled={hasReviewTab}
          onClick={() => minoStore.getState().focusDiffFile(null, null)}
        />
        <MenuItem
          title="Files"
          testId="menu-add-files"
          icon={<Files />}
          disabled={!canViewFiles(item)}
          onClick={() => minoStore.getState().openFilesTab()}
        />
        <MenuItem
          title="Terminal"
          testId="menu-add-terminal"
          icon={<Terminal />}
          disabled={item.isOffline}
          onClick={() => void openTerminal(item)}
        />
        <MenuItem title="Browser Preview" testId="menu-add-preview" icon={<Globe />} onClick={openPreview} />
      </Menu>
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
    <ContextMenu onOpenChange={setMenuOverPanel} items={<MenuItem title={`Close ${tab.label}`} onClick={onClose} />}>
      <div
        data-testid={`panel-tab-${tab.id}`}
        data-selected={isActive}
        className="row group/tab relative h-7 shrink-0 rounded-full text-muted-foreground hover:text-foreground data-[selected=true]:text-foreground"
      >
        <button
          type="button"
          aria-current={isActive}
          onClick={() => minoStore.getState().setActivePanelTab(tab.id)}
          className="flex h-full cursor-pointer items-center gap-1.5 rounded-full pr-3 pl-2.5 font-medium has-[>span]:pr-1.5"
        >
          <Icon className="size-3.5 group-hover/tab:invisible group-has-[[data-close]:focus-visible]/tab:invisible" />
          {tab.label}
          {commentCount > 0 && <Badge tone="signal">{commentCount}</Badge>}
        </button>
        <IconButton
          label={`Close ${tab.label}`}
          size="xs"
          data-close
          data-testid={`close-tab-${tab.id}`}
          onClick={onClose}
          className="absolute left-2 opacity-0 group-hover/tab:opacity-100 focus-visible:opacity-100"
        >
          <X />
        </IconButton>
      </div>
    </ContextMenu>
  );
}
