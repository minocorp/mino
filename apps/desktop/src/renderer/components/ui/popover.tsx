import { Popover as BasePopover } from "@base-ui/react/popover";
import { Check } from "lucide-react";
import type { ReactNode } from "react";

import { cn } from "../../lib/utils";

export function Popover({
  open,
  onOpenChange,
  trigger,
  children,
  side = "bottom",
  align = "start",
  sideOffset = 6,
  hasSurface = true,
  className,
}: {
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  trigger: ReactNode;
  children: ReactNode;
  side?: "top" | "bottom" | "left" | "right";
  align?: "start" | "center" | "end";
  sideOffset?: number;
  hasSurface?: boolean;
  className?: string;
}) {
  return (
    <BasePopover.Root open={open} onOpenChange={onOpenChange}>
      <BasePopover.Trigger render={<span className="inline-flex">{trigger}</span>} />
      <BasePopover.Portal>
        <BasePopover.Positioner side={side} align={align} sideOffset={sideOffset} className="z-50">
          <BasePopover.Popup
            className={cn(
              "outline-none text-[14px] leading-[20px]",
              hasSurface &&
                "rounded-[10px] p-[5px] bg-popover text-popover-foreground border border-border shadow-[0_6px_14px_rgba(0,0,0,0.28)]",
              className,
            )}
          >
            {children}
          </BasePopover.Popup>
        </BasePopover.Positioner>
      </BasePopover.Portal>
    </BasePopover.Root>
  );
}

export function MenuSurface({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div
      className={cn(
        "flex flex-col gap-[1px] rounded-[10px] p-[5px] bg-popover text-popover-foreground border border-border shadow-[0_6px_14px_rgba(0,0,0,0.28)]",
        className,
      )}
    >
      {children}
    </div>
  );
}

export function MenuSectionHeader({ children }: { children: ReactNode }) {
  return (
    <div className="px-[9px] pt-[5px] pb-[2px] text-[12px] leading-[16px] font-medium text-muted-foreground">
      {children}
    </div>
  );
}

export function MenuDivider() {
  return <div className="my-1 h-px bg-border" />;
}

export function MenuItem({
  title,
  note,
  icon,
  isChecked = false,
  isDestructive = false,
  disabled = false,
  onClick,
  testId,
}: {
  title: string;
  note?: string | null;
  icon?: ReactNode;
  isChecked?: boolean;
  isDestructive?: boolean;
  disabled?: boolean;
  onClick?: () => void;
  testId?: string;
}) {
  return (
    <button
      type="button"
      data-testid={testId}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        "w-full min-h-[29px] px-[9px] rounded-md flex items-center gap-2 text-left text-[14px] leading-[20px] transition-colors duration-100 cursor-pointer hover:bg-accent/60 active:bg-accent disabled:opacity-40 disabled:pointer-events-none",
        isDestructive ? "text-destructive" : "text-foreground",
      )}
    >
      {icon && <span className="shrink-0 flex items-center justify-center">{icon}</span>}
      <span className="truncate">{title}</span>
      {note && <span className="text-[12px] text-muted-foreground truncate">{note}</span>}
      <span className="flex-1 min-w-3" />
      {isChecked && <Check size={12} strokeWidth={2.2} className="shrink-0" />}
    </button>
  );
}
