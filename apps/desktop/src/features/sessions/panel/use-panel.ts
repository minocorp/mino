import { useMemo, useRef, type ComponentProps } from "react";

import { isUnknownMethod, type Terminal } from "@mino/client";
import type { ResizablePanel, ResizablePanelGroup } from "@mino/ui/components/resizable";

import type { ReviewTarget } from "../conversation/conversation";
import { notifyError } from "../notify-error";
import { useStore, useWorkspace } from "../use-workspace";
import { keyOf, type SessionRef } from "../workspace";

import {
  CLOSED_PANEL,
  addTerminal,
  closeTab,
  dropTerminal,
  keepTerminals,
  pickTab,
  showChanges,
  stopReviewing,
  togglePanel,
  type SessionPanel,
} from "./panel-state";

type OnResize = NonNullable<ComponentProps<typeof ResizablePanel>["onResize"]>;
type OnLayoutChanged = NonNullable<ComponentProps<typeof ResizablePanelGroup>["onLayoutChanged"]>;

export type PanelControls = {
  panel: SessionPanel;
  width: number;
  toggle: () => void;
  review: (review: ReviewTarget | null) => void;
  showAll: () => void;
  pick: (index: number) => void;
  close: (index: number) => void;
  openTerminal: () => void;
  forgetTerminal: (id: string) => void;
  keepTerminals: (terminals: readonly Terminal[]) => void;
  trackWidth: OnResize;
  saveWidth: OnLayoutChanged;
};

const NEW_TERMINAL_SIZE = { cols: 80, rows: 24 };

export function usePanel(target: SessionRef, hostName: string): PanelControls {
  const workspace = useWorkspace();
  const panels = useStore(workspace.panels);
  const key = keyOf(target);
  const panel = panels.sessions[key] ?? CLOSED_PANEL;
  const width = useRef(panels.width);

  return useMemo(() => {
    const change = (how: (current: SessionPanel) => SessionPanel) => workspace.changePanel(key, how);
    const link = () => workspace.hosts.link(target.host);

    return {
      panel,
      width: panels.width,
      toggle: () => change(togglePanel),
      review: (review) =>
        change((current) => (review ? showChanges(current, review.turn, review.path) : stopReviewing(current))),
      showAll: () => change((current) => showChanges(current, null, null)),
      pick: (index) => change((current) => pickTab(current, index)),
      close: (index) => {
        const tab = panel.tabs[index];
        if (tab?.kind === "terminal") {
          link()
            .closeTerminal(tab.id)
            .catch(() => undefined);
        }
        change((current) => closeTab(current, index));
      },
      openTerminal: () => {
        link()
          .openTerminal(target.id, NEW_TERMINAL_SIZE)
          .then((terminal) => change((current) => addTerminal(current, terminal)))
          .catch((error: unknown) =>
            notifyError(isUnknownMethod(error) ? new Error(`Update mino on ${hostName} to open terminals`) : error),
          );
      },
      forgetTerminal: (id) => change((current) => dropTerminal(current, id)),
      keepTerminals: (terminals) => change((current) => keepTerminals(current, terminals)),
      trackWidth: ({ inPixels }) => {
        width.current = Math.round(inPixels);
      },
      saveWidth: (_, { isUserInteraction }) => {
        if (isUserInteraction) {
          workspace.resizePanel(width.current);
        }
      },
    };
  }, [workspace, key, target.host, target.id, panel, panels.width, hostName]);
}
