import { ChevronRight } from "lucide-react";
import type { ReactNode } from "react";

import { cn } from "@/lib/cn";

export function Disclosure({
  label,
  isOpen,
  onToggle,
  action,
  children,
}: {
  label: ReactNode;
  isOpen: boolean;
  onToggle: () => void;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="flex w-full flex-col items-start">
      <div className="group/disclosure flex max-w-full items-center gap-1">
        <button
          type="button"
          aria-expanded={isOpen}
          onClick={onToggle}
          className="inline-flex min-w-0 cursor-pointer items-center gap-1.5 rounded-sm text-left text-muted-foreground transition-colors hover:text-foreground"
        >
          {label}
          <ChevronRight
            className={cn(
              "size-3 shrink-0 text-subtle-foreground transition-[opacity,transform]",
              isOpen ? "rotate-90" : "opacity-0 group-hover/disclosure:opacity-100",
            )}
          />
        </button>
        {action && (
          <div className="flex shrink-0 opacity-0 group-hover/disclosure:opacity-100 focus-within:opacity-100">
            {action}
          </div>
        )}
      </div>
      {isOpen && <div className="w-full">{children}</div>}
    </div>
  );
}
