import type { ReactNode } from "react";
import { ChevronRightIcon } from "lucide-react";

import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@mino/ui/components/collapsible";
import { cn } from "@mino/ui/lib/utils";

type DisclosureProps = {
  label: ReactNode;
  isQuiet?: boolean;
  children: ReactNode;
};

export function Disclosure({ label, isQuiet = false, children }: DisclosureProps) {
  return (
    <Collapsible className="flex min-w-0 flex-col">
      <CollapsibleTrigger className="group/disclosure flex max-w-full min-w-0 items-center gap-2 self-start rounded-sm text-left text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/50">
        {label}
        <ChevronRightIcon
          className={cn(
            "size-3.5 shrink-0 text-muted-foreground transition-transform group-aria-expanded/disclosure:rotate-90",
            isQuiet &&
              "opacity-0 group-hover/disclosure:opacity-100 group-focus-visible/disclosure:opacity-100 group-aria-expanded/disclosure:opacity-100",
          )}
        />
      </CollapsibleTrigger>
      <CollapsibleContent>{children}</CollapsibleContent>
    </Collapsible>
  );
}
