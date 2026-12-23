import type { ReactNode } from "react";

import { cn } from "@/lib/cn";

export function Badge({ children, tone = "neutral" }: { children: ReactNode; tone?: "neutral" | "signal" }) {
  return (
    <span
      className={cn(
        "inline-flex h-4.5 shrink-0 items-center rounded-full px-1.5 text-caption font-medium tabular-nums",
        tone === "signal" ? "bg-signal-fill text-signal-foreground" : "bg-state-selected text-muted-foreground",
      )}
    >
      {children}
    </span>
  );
}
