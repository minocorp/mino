import { useEffect, useEffectEvent } from "react";

import type { Transcript } from "@mino/client";
import { ErrorBoundary } from "@mino/ui/components/error-boundary";

import { ChangesView } from "../changes/changes-view";
import { TerminalView } from "../terminal/terminal-view";
import { useWorkspace, type FoundSession } from "../use-workspace";
import type { SessionRef } from "../workspace";

import { PanelTabs } from "./panel-tabs";
import { tabId, tabKey, tabPanelId } from "./panel-state";
import type { PanelControls } from "./use-panel";

type SidePanelProps = {
  target: SessionRef;
  found: FoundSession;
  transcript: Transcript | null;
  controls: PanelControls;
};

export function SidePanel({ target, found, transcript, controls }: SidePanelProps) {
  const { hosts } = useWorkspace();
  const { panel } = controls;
  const isOnline = !found.host.isOffline;
  const keepTerminals = useEffectEvent(controls.keepTerminals);

  useEffect(() => {
    if (!isOnline) {
      return;
    }
    let isCurrent = true;
    hosts
      .link(target.host)
      .terminals(target.id)
      .then((terminals) => isCurrent && keepTerminals(terminals))
      .catch(() => undefined);
    return () => {
      isCurrent = false;
    };
  }, [hosts, target.host, target.id, isOnline]);

  return (
    <section aria-label="Side panel" className="flex h-full min-w-0 animate-in flex-col duration-200 fade-in-0">
      <PanelTabs
        tabs={panel.tabs}
        active={panel.active}
        canOpenTerminal={isOnline}
        onPick={controls.pick}
        onClose={controls.close}
        onShowChanges={controls.showAll}
        onOpenTerminal={controls.openTerminal}
      />
      {panel.tabs.map((tab, index) => {
        const isVisible = index === panel.active;
        return (
          <div
            key={tabKey(tab)}
            role="tabpanel"
            id={tabPanelId(tab)}
            aria-labelledby={tabId(tab)}
            hidden={!isVisible}
            className="flex min-h-0 flex-1 flex-col border-t"
          >
            <ErrorBoundary
              fallback={() => <p className="px-4 py-3 text-sm text-muted-foreground">This tab could not be shown.</p>}
            >
              {tab.kind === "changes" ? (
                <ChangesView
                  target={target}
                  found={found}
                  transcript={transcript}
                  tab={tab}
                  isVisible={isVisible}
                  onShowAll={controls.showAll}
                />
              ) : (
                <TerminalView
                  host={target.host}
                  id={tab.id}
                  isVisible={isVisible}
                  onExit={() => controls.forgetTerminal(tab.id)}
                />
              )}
            </ErrorBoundary>
          </div>
        );
      })}
    </section>
  );
}
