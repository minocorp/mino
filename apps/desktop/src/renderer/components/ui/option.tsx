import { Check } from "lucide-react";
import type { ReactNode } from "react";

import { cn } from "@/lib/cn";

export interface OptionProps {
  title: string;
  note?: string | null;
  icon?: ReactNode;
  isChecked?: boolean;
  isDestructive?: boolean;
  disabled?: boolean;
  onClick?: () => void;
  testId?: string;
}

export function optionClass(isDestructive = false): string {
  return cn(
    "row min-h-7 w-full gap-2 px-2 text-ui outline-none",
    isDestructive && "text-destructive hover:bg-destructive/10 data-[highlighted]:bg-destructive/10",
  );
}

export function OptionContent({
  title,
  note,
  icon,
  isChecked = false,
}: Pick<OptionProps, "title" | "note" | "icon" | "isChecked">) {
  return (
    <>
      {icon && (
        <span className="flex size-4 shrink-0 items-center justify-center text-muted-foreground [&_svg]:size-3.5">
          {icon}
        </span>
      )}
      <span className="truncate">{title}</span>
      {note && <span className="min-w-0 truncate text-label text-muted-foreground">{note}</span>}
      {isChecked && <Check className="ml-auto size-3.5 shrink-0" />}
    </>
  );
}
