import { type RefObject, useEffect, useRef, useState } from "react";

const RESUME_WITHIN = 48;
const UPWARD_KEYS = new Set(["ArrowUp", "PageUp", "Home"]);

export interface Follow {
  isFollowing: boolean;
  isDragging: boolean;
  top: number;
}

export function shouldFollow(
  { isFollowing, isDragging, top }: Follow,
  next: { top: number; distanceToEnd: number },
): boolean {
  if (next.distanceToEnd < 1) return true;
  const isMovingUp = next.top < top;
  if (isFollowing) return !(isDragging && isMovingUp);
  return next.distanceToEnd < RESUME_WITHIN && !isMovingUp;
}

export function useFollowEnd(scrollRef: RefObject<HTMLElement | null>, contentRef: RefObject<HTMLElement | null>) {
  const [isFollowing, setIsFollowing] = useState(true);
  const follow = useRef<Follow>({ isFollowing: true, isDragging: false, top: 0 });

  useEffect(() => {
    const scroller = scrollRef.current;
    const content = contentRef.current;
    if (!scroller || !content) return;

    const observer = new ResizeObserver(() => {
      if (follow.current.isFollowing) scroller.scrollTop = scroller.scrollHeight;
    });
    observer.observe(scroller);
    observer.observe(content);

    const release = () => {
      if (scroller.scrollTop > 0) follow.current.isFollowing = false;
    };
    const listeners = new AbortController();
    const { signal } = listeners;
    scroller.addEventListener("wheel", ({ deltaY }) => deltaY < 0 && release(), { signal, passive: true });
    scroller.addEventListener("keydown", ({ key }) => UPWARD_KEYS.has(key) && release(), { signal });
    scroller.addEventListener("pointerdown", () => (follow.current.isDragging = true), { signal });
    const endDrag = ({ buttons }: PointerEvent) => {
      if (buttons === 0) follow.current.isDragging = false;
    };
    window.addEventListener("pointermove", endDrag, { signal });
    window.addEventListener("pointerup", endDrag, { signal });

    return () => {
      observer.disconnect();
      listeners.abort();
    };
  }, [scrollRef, contentRef]);

  const trackScroll = ({ scrollTop: top, scrollHeight, clientHeight }: HTMLElement) => {
    const next = shouldFollow(follow.current, { top, distanceToEnd: scrollHeight - top - clientHeight });
    follow.current = { ...follow.current, isFollowing: next, top };
    setIsFollowing(next);
  };

  return { isFollowing, trackScroll };
}
