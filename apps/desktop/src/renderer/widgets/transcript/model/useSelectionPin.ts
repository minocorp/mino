import { defaultRangeExtractor, type Range } from "@tanstack/react-virtual";
import { type RefObject, useCallback, useEffect, useRef } from "react";

function rowIndexOf(node: Node | null, container: HTMLElement): number | null {
  const element = node instanceof Element ? node : node?.parentElement;
  const row = element?.closest<HTMLElement>("[data-index]");
  return row && container.contains(row) ? Number(row.dataset.index) : null;
}

export function useSelectionPin(scrollRef: RefObject<HTMLElement | null>): (range: Range) => number[] {
  const pinned = useRef<{ first: number; last: number } | null>(null);

  useEffect(() => {
    const updatePin = () => {
      const selection = window.getSelection();
      const container = scrollRef.current;
      if (!selection || selection.isCollapsed || !container) {
        pinned.current = null;
        return;
      }
      const anchor = rowIndexOf(selection.anchorNode, container);
      const focus = rowIndexOf(selection.focusNode, container);
      if (anchor === null || focus === null) return;
      pinned.current = { first: Math.min(anchor, focus), last: Math.max(anchor, focus) };
    };
    document.addEventListener("selectionchange", updatePin);
    return () => document.removeEventListener("selectionchange", updatePin);
  }, [scrollRef]);

  return useCallback((range: Range) => {
    const visible = defaultRangeExtractor(range);
    if (!pinned.current) return visible;
    const { first, last } = pinned.current;
    const kept = Array.from({ length: last - first + 1 }, (_, offset) => first + offset);
    return [...new Set([...visible, ...kept])].filter((index) => index < range.count).sort((a, b) => a - b);
  }, []);
}
