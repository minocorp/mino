import { cn } from "cn";
import type { ComponentProps, ReactNode } from "react";

import { Button } from "@mino/ui/components/button";

type NavButtonProps = Omit<ComponentProps<typeof Button>, "children" | "className"> & {
  icon: ReactNode;
  label: string;
  hint?: ReactNode;
  isCurrent: boolean;
};

export function NavButton({ icon, label, hint, isCurrent, ...props }: NavButtonProps) {
  return (
    <Button
      variant="ghost"
      aria-current={isCurrent}
      className={cn(
        "h-8 w-full justify-start gap-2 rounded-md px-2 font-normal hover:bg-state-hover dark:hover:bg-state-hover",
        isCurrent ? "bg-state-selected font-medium" : "[&_svg]:text-muted-foreground",
      )}
      {...props}
    >
      {icon}
      {label}
      {hint && <span className="ml-auto">{hint}</span>}
    </Button>
  );
}
