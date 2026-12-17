import type { ComponentProps } from "react";

import { Button } from "@mino/ui/components/button";
import { cn } from "@mino/ui/lib/utils";

type IconButtonProps = ComponentProps<typeof Button> & {
  label: string;
};

export function IconButton({ label, className, ...props }: IconButtonProps) {
  return (
    <Button
      variant="ghost"
      size="icon-sm"
      title={label}
      aria-label={label}
      className={cn("size-7 text-muted-foreground", className)}
      {...props}
    />
  );
}
