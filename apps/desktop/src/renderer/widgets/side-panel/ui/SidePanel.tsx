import { cn } from "cn";
import type { ReactNode } from "react";
import type { InboxItem } from "@mino/client";
import type { PanelTab } from "@mino/state";

import { keyOf } from "@/entities/session";
import { TaskOutput } from "@/features/background-tasks";
import { DEFAULT_PREVIEW_URL } from "@/features/panel-tabs";
import { PreviewPane } from "@/features/preview";
import { ReviewPanel } from "@/features/review";
import { TerminalPane } from "@/features/terminal";
import { minoStore, useMino } from "@/shared/model/store";
import { FilesPanel } from "./FilesPanel";

interface SidePanelProps {
  item: InboxItem;
  width: number | null;
  renderSubagent: (subagentId: string) => ReactNode;
}

export function SidePanel({ item, width, renderSubagent }: SidePanelProps) {
  const tabs = useMino((s) => s.panelTabs);
  const activeTabId = useMino((s) => s.activePanelTabId);

  return (
    <aside
      data-testid="side-panel"
      className={cn("flex h-full min-w-0 flex-col", width === null ? "flex-1" : "shrink-0")}
      style={{ width: width ?? undefined }}
    >
      {tabs.map((tab) => {
        const isVisible = tab.id === activeTabId;
        return (
          <div key={tab.id} className={isVisible ? "flex min-h-0 flex-1 flex-col" : "hidden"}>
            <PanelContent tab={tab} item={item} isVisible={isVisible} renderSubagent={renderSubagent} />
          </div>
        );
      })}
    </aside>
  );
}

interface PanelContentProps extends Pick<SidePanelProps, "item" | "renderSubagent"> {
  tab: PanelTab;
  isVisible: boolean;
}

function PanelContent({ tab, item, isVisible, renderSubagent }: PanelContentProps) {
  switch (tab.kind) {
    case "review":
      return <ReviewPanel item={item} />;
    case "files":
      return <FilesPanel key={keyOf(item)} item={item} tab={tab} isVisible={isVisible} />;
    case "preview":
      return (
        <PreviewPane
          tabId={tab.id}
          item={item}
          initialUrl={tab.previewUrl ?? DEFAULT_PREVIEW_URL}
          isVisible={isVisible}
        />
      );
    case "subagent":
      return tab.subagentId ? renderSubagent(tab.subagentId) : null;
    case "output":
      return tab.task ? <TaskOutput item={item} task={tab.task} isVisible={isVisible} /> : null;
    case "terminal": {
      const { terminalId } = tab;
      if (!terminalId) return null;
      return (
        <TerminalPane
          host={item.host}
          terminalId={terminalId}
          isVisible={isVisible}
          onExited={() => minoStore.getState().dropTerminalTab(keyOf(item), terminalId)}
        />
      );
    }
  }
}
