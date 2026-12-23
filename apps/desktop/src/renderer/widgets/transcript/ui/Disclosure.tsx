import { cn } from "cn";
import { ChevronRight } from "lucide-react";
import type { ReactNode } from "react";

import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@mino/ui/components/collapsible";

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
    <Collapsible open={isOpen} onOpenChange={onToggle} className="flex w-full flex-col items-start">
      <CollapsibleTrigger className="group/disclosure inline-flex max-w-full items-center gap-1.5 rounded-sm text-left text-muted-foreground transition-colors hover:text-foreground">
        {label}
        <ChevronRight
          className={cn(
            "size-3 shrink-0 text-subtle-foreground transition-[opacity,transform]",
            isOpen ? "rotate-90" : "opacity-0 group-hover/disclosure:opacity-100",
          )}
        />
      </CollapsibleTrigger>
      <CollapsibleContent className="w-full">{children}</CollapsibleContent>
    </Collapsible>
  );
}
