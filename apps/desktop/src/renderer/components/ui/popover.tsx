import { Popover as BasePopover } from "@base-ui/react/popover";
import type { ReactElement, ReactNode } from "react";

import { cn } from "@/lib/cn";
import { OptionContent, type OptionProps, optionClass } from "./option";

export interface PopupPlacement {
  side?: "top" | "bottom" | "left" | "right";
  align?: "start" | "center" | "end";
}

export function Popover({
  trigger,
  children,
  side = "bottom",
  align = "start",
  className,
}: PopupPlacement & { trigger: ReactElement; children: ReactNode; className?: string }) {
  return (
    <BasePopover.Root>
      <BasePopover.Trigger render={trigger} />
      <BasePopover.Portal>
        <BasePopover.Positioner side={side} align={align} sideOffset={6} collisionPadding={8} className="z-50">
          <BasePopover.Popup className={cn("popup flex flex-col p-1 text-ui", className)}>{children}</BasePopover.Popup>
        </BasePopover.Positioner>
      </BasePopover.Portal>
    </BasePopover.Root>
  );
}

export function PopoverItem({ isDestructive, disabled, onClick, testId, ...content }: OptionProps) {
  return (
    <BasePopover.Close
      data-testid={testId}
      disabled={disabled}
      aria-pressed={content.isChecked}
      onClick={onClick}
      className={optionClass(isDestructive)}
    >
      <OptionContent {...content} />
    </BasePopover.Close>
  );
}
