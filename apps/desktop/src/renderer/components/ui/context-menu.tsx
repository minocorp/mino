import { type ReactNode, useEffect, useState } from "react";
import { createPortal } from "react-dom";

import { MenuSurface } from "./popover";

export interface ContextMenuState {
  x: number;
  y: number;
}

export function useContextMenu() {
  const [pos, setPos] = useState<ContextMenuState | null>(null);

  const onContextMenu = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const x = Math.min(e.clientX, window.innerWidth - 210);
    const y = Math.min(e.clientY, window.innerHeight - 240);
    setPos({ x: Math.max(8, x), y: Math.max(8, y) });
  };

  const close = () => setPos(null);

  return { pos, onContextMenu, close };
}

export function ContextMenuPortal({
  pos,
  onClose,
  children,
}: {
  pos: ContextMenuState | null;
  onClose: () => void;
  children: ReactNode;
}) {
  useEffect(() => {
    if (!pos) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [pos, onClose]);

  if (!pos) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-50"
      onClick={onClose}
      onContextMenu={(e) => {
        e.preventDefault();
        onClose();
      }}
    >
      <div
        style={{ left: pos.x, top: pos.y }}
        className="fixed"
        onClick={(e) => e.stopPropagation()}
      >
        <MenuSurface className="w-[196px]">{children}</MenuSurface>
      </div>
    </div>,
    document.body,
  );
}
