import { ContextMenu as BaseContextMenu } from "@base-ui/react/context-menu";
import { Menu as BaseMenu } from "@base-ui/react/menu";
import type { ReactElement, ReactNode } from "react";

import { cn } from "@/lib/cn";
import { OptionContent, type OptionProps, optionClass } from "./option";
import type { PopupPlacement } from "./popover";
import { SwitchTrack } from "./switch";

const POPUP = "popup flex max-h-[var(--available-height)] flex-col overflow-y-auto p-1 text-ui";

export function Menu({
  trigger,
  children,
  side = "bottom",
  align = "start",
  finalFocus,
  onOpenChange,
  className,
}: PopupPlacement & {
  trigger: ReactElement;
  children: ReactNode;
  finalFocus?: () => HTMLElement | null;
  onOpenChange?: (isOpen: boolean) => void;
  className?: string;
}) {
  return (
    <BaseMenu.Root onOpenChange={(isOpen) => onOpenChange?.(isOpen)}>
      <BaseMenu.Trigger render={trigger} />
      <BaseMenu.Portal>
        <BaseMenu.Positioner side={side} align={align} sideOffset={6} collisionPadding={8} className="z-50">
          <BaseMenu.Popup finalFocus={finalFocus} className={cn(POPUP, className)}>
            {children}
          </BaseMenu.Popup>
        </BaseMenu.Positioner>
      </BaseMenu.Portal>
    </BaseMenu.Root>
  );
}

export function ContextMenu({
  items,
  disabled = false,
  onOpenChange,
  children,
}: {
  items: ReactNode;
  disabled?: boolean;
  onOpenChange?: (isOpen: boolean) => void;
  children: ReactElement;
}) {
  return (
    <BaseContextMenu.Root disabled={disabled} onOpenChange={(isOpen) => onOpenChange?.(isOpen)}>
      <BaseContextMenu.Trigger render={children} />
      <BaseContextMenu.Portal>
        <BaseContextMenu.Positioner collisionPadding={8} className="z-50">
          <BaseContextMenu.Popup className={cn(POPUP, "w-49")}>{items}</BaseContextMenu.Popup>
        </BaseContextMenu.Positioner>
      </BaseContextMenu.Portal>
    </BaseContextMenu.Root>
  );
}

export function MenuHeading({ children }: { children: ReactNode }) {
  return <div className="px-2 pt-1.5 pb-1 text-caption font-medium text-muted-foreground">{children}</div>;
}

export function MenuDivider() {
  return <div role="separator" className="mx-2 my-1 h-px shrink-0 bg-border" />;
}

export function MenuItem({
  isDestructive,
  disabled,
  closeOnClick,
  onClick,
  testId,
  ...content
}: OptionProps & { closeOnClick?: boolean }) {
  return (
    <BaseMenu.Item
      data-testid={testId}
      disabled={disabled}
      closeOnClick={closeOnClick}
      onClick={onClick}
      className={optionClass(isDestructive)}
    >
      <OptionContent {...content} />
    </BaseMenu.Item>
  );
}

export function MenuSwitchItem({
  title,
  checked,
  onCheckedChange,
}: {
  title: string;
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
}) {
  return (
    <BaseMenu.CheckboxItem
      checked={checked}
      onCheckedChange={(next) => onCheckedChange(next)}
      className={optionClass()}
    >
      <span className="flex-1 truncate">{title}</span>
      <SwitchTrack checked={checked} />
    </BaseMenu.CheckboxItem>
  );
}
