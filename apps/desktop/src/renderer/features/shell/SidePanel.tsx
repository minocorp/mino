import type { InboxItem } from "@mino/client";
import type { PanelTab } from "@mino/state";

import { DEFAULT_PREVIEW_URL } from "@/actions/panel";
import { keyOf } from "@/actions/sessions";
import { FilesPanel } from "@/features/files/FilesPanel";
import { PreviewPane } from "@/features/preview/PreviewPane";
import { ReviewPanel } from "@/features/review/ReviewPanel";
import { SubagentPane } from "@/features/subagent/SubagentPane";
import { TerminalPane } from "@/features/terminal/TerminalPane";
import { cn } from "@/lib/cn";
import { minoStore, useMino } from "@/state/store";

export function SidePanel({ item, width }: { item: InboxItem; width: number | null }) {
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
            <PanelContent tab={tab} item={item} isVisible={isVisible} />
          </div>
        );
      })}
    </aside>
  );
}

function PanelContent({ tab, item, isVisible }: { tab: PanelTab; item: InboxItem; isVisible: boolean }) {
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
      return tab.subagentId ? <SubagentPane item={item} subagentId={tab.subagentId} /> : null;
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
