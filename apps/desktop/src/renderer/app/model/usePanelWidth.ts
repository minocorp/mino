import { type RefObject, useEffect, useState } from "react";
import { PANEL_WIDTH } from "@mino/state";

import { useMino } from "@/shared/model/store";

const MIN_CONVERSATION_WIDTH = 340;
const MAX_PANEL_SHARE = 0.7;

export function usePanelWidth(containerRef: RefObject<HTMLElement | null>): number {
  const wanted = useMino((s) => s.panelWidth);
  const [containerWidth, setContainerWidth] = useState(Number.POSITIVE_INFINITY);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const observer = new ResizeObserver(([entry]) => setContainerWidth(entry.contentRect.width));
    observer.observe(container);
    return () => observer.disconnect();
  }, [containerRef]);

  const widest = Math.min(containerWidth * MAX_PANEL_SHARE, containerWidth - MIN_CONVERSATION_WIDTH);
  return Math.round(Math.max(PANEL_WIDTH.min, Math.min(wanted, widest)));
}
