import { cn } from "cn";
import { ChevronRight } from "lucide-react";
import type { ReactNode } from "react";

import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@mino/ui/components/collapsible";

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
    <Collapsible open={isOpen} onOpenChange={onToggle} className="flex w-full flex-col items-start">
      <div className="group/disclosure flex max-w-full items-center gap-1">
        <CollapsibleTrigger className="inline-flex min-h-6 min-w-0 items-center gap-1.5 rounded-sm text-left text-muted-foreground transition-colors hover:text-foreground">
          {label}
          <ChevronRight
            className={cn(
              "size-3 shrink-0 text-subtle-foreground transition-[opacity,transform]",
              isOpen ? "rotate-90" : "opacity-0 group-hover/disclosure:opacity-100",
            )}
          />
        </CollapsibleTrigger>
        {action && (
          <div className="flex shrink-0 opacity-0 group-hover/disclosure:opacity-100 focus-within:opacity-100">
            {action}
          </div>
        )}
      </div>
      <CollapsibleContent className="w-full">{children}</CollapsibleContent>
    </Collapsible>
  );
}
