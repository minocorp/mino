import type { ReactNode } from "react";

import { cn } from "@/lib/cn";

export function HoverActions({ align, children }: { align: "start" | "end"; children: ReactNode }) {
  return (
    <div
      className={cn(
        "absolute top-full flex items-center gap-0.5 pt-0.5 opacity-0 transition-opacity group-hover/actions:opacity-100 focus-within:opacity-100 has-[[data-popup-open]]:opacity-100",
        align === "start" ? "-left-1" : "-right-1",
      )}
    >
      {children}
    </div>
  );
}
