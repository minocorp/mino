import type { ReactNode } from "react";

import { cn } from "@mino/ui/lib/utils";

type HoverActionsProps = {
  align: "start" | "end";
  children: ReactNode;
};

export function HoverActions({ align, children }: HoverActionsProps) {
  return (
    <div
      className={cn(
        "absolute top-full flex gap-0.5 pt-0.5 opacity-0 transition-opacity group-hover/message:opacity-100 focus-within:opacity-100 has-data-popup-open:opacity-100 pointer-coarse:opacity-100",
        align === "end" ? "right-0" : "-left-1.5",
      )}
    >
      {children}
    </div>
  );
}
