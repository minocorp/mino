import { type RefObject, useEffect } from "react";

import { bridgeSync } from "@/shared/api/bridge";

const MOBILE_WIDTH = 390;
const MIN_SIZE = 100;

export type Viewport = "desktop" | "mobile";

function measure(container: HTMLElement, viewport: Viewport) {
  const { left, top, width: available, height } = container.getBoundingClientRect();
  const width = viewport === "mobile" ? Math.min(MOBILE_WIDTH, available) : available;
  return {
    x: Math.round(left + (available - width) / 2),
    y: Math.round(top),
    width: Math.max(MIN_SIZE, Math.round(width)),
    height: Math.max(MIN_SIZE, Math.round(height)),
  };
}

export function usePreviewBounds(
  containerRef: RefObject<HTMLElement | null>,
  { tabId, url, viewport, isVisible }: { tabId: string; url: string; viewport: Viewport; isVisible: boolean },
): void {
  useEffect(() => {
    const container = containerRef.current;
    if (!container || !isVisible) return;

    const sync = () => void bridgeSync().preview.open(tabId, url, measure(container, viewport));
    sync();
    const observer = new ResizeObserver(sync);
    observer.observe(container);
    window.addEventListener("resize", sync);

    return () => {
      observer.disconnect();
      window.removeEventListener("resize", sync);
      void bridgeSync().preview.hide();
    };
  }, [containerRef, tabId, url, viewport, isVisible]);
}
