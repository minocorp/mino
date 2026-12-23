import { ChevronRight } from "lucide-react";
import type { ReactNode } from "react";

import { cn } from "@/lib/cn";

export function Disclosure({
  label,
  isOpen,
  onToggle,
  children,
}: {
  label: ReactNode;
  isOpen: boolean;
  onToggle: () => void;
  children: ReactNode;
}) {
  return (
    <div className="flex w-full flex-col items-start">
      <button
        type="button"
        aria-expanded={isOpen}
        onClick={onToggle}
        className="group/disclosure inline-flex max-w-full cursor-pointer items-center gap-1.5 rounded-sm text-left text-muted-foreground transition-colors hover:text-foreground"
      >
        {label}
        <ChevronRight
          className={cn(
            "size-3 shrink-0 text-subtle-foreground transition-[opacity,transform]",
            isOpen ? "rotate-90" : "opacity-0 group-hover/disclosure:opacity-100",
          )}
        />
      </button>
      {isOpen && <div className="w-full">{children}</div>}
    </div>
  );
}
