import { ChevronDown } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";

import { cn } from "@/lib/cn";

export function PlaceTrigger({
  icon,
  label,
  isProminent = false,
  ...props
}: ComponentProps<"button"> & { icon: ReactNode; label: string; isProminent?: boolean }) {
  return (
    <button type="button" {...props} className="row h-7 min-w-0 gap-1.5 rounded-full px-2 text-muted-foreground">
      <span className="shrink-0 [&_svg]:size-3.5">{icon}</span>
      <span className={cn("max-w-45 truncate", isProminent && "font-medium text-foreground")}>{label}</span>
      <ChevronDown className="size-3 shrink-0 text-subtle-foreground" />
    </button>
  );
}
