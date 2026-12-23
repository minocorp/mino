import { cn } from "cn";
import { ChevronRight } from "lucide-react";
import type { ReactNode } from "react";

export function GroupHeader({
  title,
  count,
  tone,
  isCollapsed = false,
  onToggle,
  actions,
}: {
  title: string;
  count?: number;
  tone?: "warning";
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
        className={cn(
          "flex h-6 min-w-0 cursor-pointer items-center gap-1.5 text-xs font-semibold transition-colors disabled:cursor-default",
          tone === "warning" ? "text-warning" : "text-muted-foreground enabled:hover:text-foreground",
        )}
      >
        <span className="truncate">{title}</span>
        {count !== undefined && <span className="font-normal tabular-nums">{count}</span>}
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
