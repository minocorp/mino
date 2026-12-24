import { type RefObject, useEffect } from "react";

import { bridgeSync } from "@/shared/api/bridge";
import { nativeBounds, type Viewport } from "../lib/nativeBounds";

export function usePreviewBounds(
  containerRef: RefObject<HTMLElement | null>,
  { tabId, url, viewport, isVisible }: { tabId: string; url: string; viewport: Viewport; isVisible: boolean },
): void {
  useEffect(() => {
    const container = containerRef.current;
    if (!container || !isVisible) return;

    const sync = () => {
      const { preview, zoomFactor } = bridgeSync();
      void preview.open(tabId, url, nativeBounds(container.getBoundingClientRect(), { zoom: zoomFactor(), viewport }));
    };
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
