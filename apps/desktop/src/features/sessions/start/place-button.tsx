import type { ComponentProps } from "react";
import { ChevronDownIcon, type LucideIcon } from "lucide-react";

import { Button } from "@mino/ui/components/button";
import { cn } from "@mino/ui/lib/utils";

type PlaceButtonProps = ComponentProps<typeof Button> & {
  icon: LucideIcon;
  label: string;
};

export function PlaceButton({ icon: Icon, label, className, ...props }: PlaceButtonProps) {
  return (
    <Button
      variant="ghost"
      size="sm"
      className={cn("min-w-0 gap-2 px-2 font-normal text-muted-foreground", className)}
      {...props}
    >
      <Icon className="text-muted-foreground" />
      <span className="truncate">{label}</span>
      <ChevronDownIcon className="size-3.5 text-muted-foreground" />
    </Button>
  );
}
