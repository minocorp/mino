import { type KeyboardEvent, type PointerEvent, useRef } from "react";

import { cn } from "@/lib/cn";

const KEY_STEP = 16;

export function ResizeHandle({
  label,
  width,
  limits,
  onResize,
  isInverted = false,
  hasLine = false,
}: {
  label: string;
  width: number;
  limits: { min: number; max: number; initial: number };
  onResize: (width: number) => void;
  isInverted?: boolean;
  hasLine?: boolean;
}) {
  const start = useRef({ x: 0, width });
  const direction = isInverted ? -1 : 1;

  const handleKeyDown = (event: KeyboardEvent) => {
    if (event.key === "ArrowLeft") onResize(width - direction * KEY_STEP);
    else if (event.key === "ArrowRight") onResize(width + direction * KEY_STEP);
    else if (event.key === "Enter") onResize(limits.initial);
    else return;
    event.preventDefault();
  };

  const startResize = (event: PointerEvent) => {
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    start.current = { x: event.clientX, width };
  };

  const resize = (event: PointerEvent) => {
    if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
    onResize(start.current.width + direction * (event.clientX - start.current.x));
  };

  return (
    <div
      role="separator"
      tabIndex={0}
      aria-label={label}
      aria-orientation="vertical"
      aria-valuenow={width}
      aria-valuemin={limits.min}
      aria-valuemax={limits.max}
      onKeyDown={handleKeyDown}
      onPointerDown={startResize}
      onPointerMove={resize}
      onDoubleClick={() => onResize(limits.initial)}
      className={cn("group/resize relative z-20 w-px shrink-0 cursor-col-resize outline-none", hasLine && "bg-border")}
    >
      <div className="absolute inset-y-0 -inset-x-1" />
      <div className="absolute inset-y-0 -left-px w-0.75 bg-signal/70 opacity-0 transition-opacity group-hover/resize:opacity-100 group-focus-visible/resize:opacity-100" />
    </div>
  );
}
