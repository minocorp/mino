import { cn } from "cn";
import type { ComponentProps, ReactNode } from "react";

import { Button } from "@mino/ui/components/button";
import { Kbd } from "@mino/ui/components/kbd";
import { Tooltip, TooltipContent, TooltipTrigger } from "@mino/ui/components/tooltip";

const GHOST =
  "text-muted-foreground hover:bg-state-hover aria-expanded:bg-state-active aria-pressed:bg-state-selected aria-pressed:text-foreground dark:hover:bg-state-hover";

type IconButtonProps = Omit<ComponentProps<typeof Button>, "children" | "size" | "title" | "className"> & {
  children: ReactNode;
  label: string;
  keys?: string;
  size?: "icon-xs" | "icon-sm";
  className?: string;
};

export function IconButton({
  children,
  label,
  keys,
  variant = "ghost",
  size = "icon-sm",
  className,
  ...props
}: IconButtonProps) {
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Button
            aria-label={label}
            variant={variant}
            size={size}
            className={cn(variant === "ghost" && GHOST, className)}
            {...props}
          >
            {children}
          </Button>
        }
      />
      <TooltipContent>
        {label}
        {keys && <Kbd>{keys}</Kbd>}
      </TooltipContent>
    </Tooltip>
  );
}
