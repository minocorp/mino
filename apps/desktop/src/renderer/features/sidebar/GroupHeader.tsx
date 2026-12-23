import { ChevronRight } from "lucide-react";
import type { ReactNode } from "react";

import { cn } from "@/lib/cn";

export function GroupHeader({
  title,
  isCollapsed = false,
  onToggle,
  actions,
}: {
  title: string;
  isCollapsed?: boolean;
  onToggle?: () => void;
  actions?: ReactNode;
}) {
  return (
    <div className="group/header flex h-6 items-center justify-between gap-1 pr-1 pl-2">
      <button
        type="button"
        disabled={!onToggle}
        aria-expanded={onToggle && !isCollapsed}
        onClick={onToggle}
        className="flex min-w-0 cursor-pointer items-center gap-1 text-label font-medium text-muted-foreground transition-colors enabled:hover:text-foreground disabled:cursor-default"
      >
        <span className="truncate">{title}</span>
        {onToggle && (
          <ChevronRight
            className={cn(
              "size-3 shrink-0 text-subtle-foreground transition-[opacity,transform]",
              !isCollapsed && "rotate-90 opacity-0 group-hover/header:opacity-100",
            )}
          />
        )}
      </button>
      {actions && (
        <div className="flex items-center gap-0.5 opacity-0 transition-opacity group-hover/header:opacity-100 focus-within:opacity-100 has-[[data-popup-open]]:opacity-100">
          {actions}
        </div>
      )}
    </div>
  );
}
