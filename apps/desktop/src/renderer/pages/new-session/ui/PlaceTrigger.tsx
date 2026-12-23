import { cn } from "cn";
import { ChevronDown } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";

import { Button } from "@mino/ui/components/button";

export function PlaceTrigger({
  icon,
  label,
  isProminent = false,
  ...props
}: Omit<ComponentProps<typeof Button>, "children"> & { icon: ReactNode; label: string; isProminent?: boolean }) {
  return (
    <Button
      variant="ghost"
      size="sm"
      {...props}
      className="min-w-0 shrink px-2 font-normal text-muted-foreground hover:bg-state-hover dark:hover:bg-state-hover"
    >
      {icon}
      <span className={cn("max-w-45 truncate", isProminent && "font-medium text-foreground")}>{label}</span>
      <ChevronDown className="size-3 text-subtle-foreground" />
    </Button>
  );
}
