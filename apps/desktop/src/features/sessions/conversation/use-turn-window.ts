import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState, type RefObject } from "react";

import type { OutlinedTurn } from "./outline";
import { sumOf, tailWindow, windowAround } from "./turn-window";

const WINDOWED_ENTRIES = 400;
const FIRST_ENTRIES = 200;
const ESTIMATED_TURN_PX = 240;
const OVERSCAN_PX = 1600;
const EARLIER_PX = 1200;
const VIEWPORT = "[data-slot=message-scroller-viewport]";
const ITEMS = ":scope > [data-message-id]";

type Range = {
  first: number;
  last: number | null;
};

type Anchor = {
  id: string;
  top: number;
};

export type TurnLayout = {
  start: number;
  end: number;
  before: number;
  after: number;
};

export function useTurnWindow(
  content: RefObject<HTMLDivElement | null>,
  turns: readonly OutlinedTurn[],
  onNearStart: () => void,
): TurnLayout {
  const isWindowed = turns.reduce((total, turn) => total + turn.size, 0) > WINDOWED_ENTRIES;
  const [range, setRange] = useState<Range | null>(() => (isWindowed ? tailRange(turns) : null));
  const heights = useRef(new Map<number, number>());
  const anchor = useRef<Anchor | null>(null);
  const latest = useRef({ turns, range, isWindowed });
  const nearStart = useEffectEvent(onNearStart);
  const firstTurn = turns[0]?.id;

  useLayoutEffect(() => {
    latest.current = { turns, range, isWindowed };
  });

  useLayoutEffect(() => {
    const element = content.current;
    const viewport = element?.closest<HTMLElement>(VIEWPORT);
    if (!element || !viewport) {
      return;
    }
    let frame = 0;
    const update = () => {
      frame = 0;
      const top = follow(element, viewport, latest.current, heights.current, setRange, anchor);
      if (top < EARLIER_PX) {
        nearStart();
      }
    };
    const schedule = () => {
      if (frame === 0) {
        frame = requestAnimationFrame(update);
      }
    };
    update();
    viewport.addEventListener("scroll", schedule, { passive: true });
    const resize = new ResizeObserver(schedule);
    resize.observe(viewport);
    return () => {
      cancelAnimationFrame(frame);
      viewport.removeEventListener("scroll", schedule);
      resize.disconnect();
    };
  }, [content, isWindowed]);

  useLayoutEffect(() => {
    const element = content.current;
    const viewport = element?.closest<HTMLElement>(VIEWPORT);
    const held = anchor.current;
    if (!element || !viewport || !held || !isWindowed || isAtEnd(viewport)) {
      return;
    }
    const target = element.querySelector<HTMLElement>(`:scope > [data-message-id="${held.id}"]`);
    if (!target) {
      return;
    }
    const shift = topWithin(target, viewport) - held.top;
    if (Math.abs(shift) > 0.5) {
      viewport.scrollTop += shift;
    }
  }, [content, isWindowed, range, firstTurn]);

  useEffect(() => {
    if (!isWindowed) {
      setRange(null);
      anchor.current = null;
    }
  }, [isWindowed]);

  if (!isWindowed || !range) {
    return { start: 0, end: turns.length, before: 0, after: 0 };
  }
  const sizes = turns.map((turn) => heights.current.get(turn.id) ?? ESTIMATED_TURN_PX);
  const found = turns.findIndex((turn) => turn.id >= range.first);
  const start = found === -1 ? Math.max(0, turns.length - 1) : found;
  const last = range.last === null ? -1 : turns.findLastIndex((turn) => turn.id <= (range.last ?? 0));
  const end = range.last === null ? turns.length : Math.max(start + 1, last + 1);
  return { start, end, before: sumOf(sizes, 0, start), after: sumOf(sizes, end, turns.length) };
}

function follow(
  element: HTMLElement,
  viewport: HTMLElement,
  { turns, range, isWindowed }: { turns: readonly OutlinedTurn[]; range: Range | null; isWindowed: boolean },
  heights: Map<number, number>,
  setRange: (range: Range) => void,
  anchor: RefObject<Anchor | null>,
): number {
  const items = [...element.querySelectorAll<HTMLElement>(ITEMS)];
  for (const item of items) {
    heights.set(Number(item.dataset.messageId), item.getBoundingClientRect().height);
  }
  const first = items[0];
  if (!isWindowed || !first) {
    return viewport.scrollTop;
  }
  const index = turns.findIndex((turn) => String(turn.id) === first.dataset.messageId);
  const sizes = turns.map((turn) => heights.get(turn.id) ?? ESTIMATED_TURN_PX);
  const top = sumOf(sizes, 0, Math.max(index, 0)) - topWithin(first, viewport);
  anchor.current = anchorOf(items, viewport);
  const next = windowAround(sizes, top, viewport.clientHeight, OVERSCAN_PX);
  const wanted = {
    first: turns[next.start].id,
    last: next.end === turns.length ? null : turns[next.end - 1].id,
  };
  if (wanted.first !== range?.first || wanted.last !== range?.last) {
    setRange(wanted);
  }
  return next.start === 0 ? top : Number.POSITIVE_INFINITY;
}

function tailRange(turns: readonly OutlinedTurn[]): Range {
  const { start } = tailWindow(
    turns.map((turn) => turn.size),
    FIRST_ENTRIES,
  );
  return { first: turns[start]?.id ?? 0, last: null };
}

function anchorOf(items: HTMLElement[], viewport: HTMLElement): Anchor | null {
  const item = items.find((candidate) => topWithin(candidate, viewport) + candidate.offsetHeight > 0);
  return item?.dataset.messageId ? { id: item.dataset.messageId, top: topWithin(item, viewport) } : null;
}

function topWithin(element: HTMLElement, viewport: HTMLElement): number {
  return element.getBoundingClientRect().top - viewport.getBoundingClientRect().top;
}

function isAtEnd(viewport: HTMLElement): boolean {
  return viewport.scrollHeight - viewport.scrollTop - viewport.clientHeight < 2;
}
