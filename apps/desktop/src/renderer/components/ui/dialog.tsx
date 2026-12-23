import { Dialog as BaseDialog } from "@base-ui/react/dialog";
import { X } from "lucide-react";
import { useRef, type ReactNode, type RefObject } from "react";

import { cn } from "@/lib/cn";
import { Button, IconButton } from "./button";

export function Dialog({
  open,
  onClose,
  children,
  align = "center",
  className,
  ariaLabel,
  initialFocus,
  testId,
}: {
  open: boolean;
  onClose: () => void;
  children: ReactNode;
  align?: "center" | "top";
  className?: string;
  ariaLabel?: string;
  initialFocus?: RefObject<HTMLElement | null>;
  testId: string;
}) {
  const popupRef = useRef<HTMLDivElement>(null);

  return (
    <BaseDialog.Root open={open} onOpenChange={(next) => !next && onClose()}>
      <BaseDialog.Portal>
        <BaseDialog.Backdrop className="fixed inset-0 z-50 bg-scrim transition-opacity duration-150 data-[starting-style]:opacity-0 data-[ending-style]:opacity-0" />
        <BaseDialog.Viewport
          data-testid={testId}
          className={cn(
            "fixed inset-0 z-50 flex justify-center px-6",
            align === "center" ? "items-center py-6" : "items-start pt-22",
          )}
        >
          <BaseDialog.Popup
            ref={popupRef}
            aria-label={ariaLabel}
            initialFocus={initialFocus ?? popupRef}
            className={cn(
              "popup w-full overflow-hidden rounded-xl shadow-dialog text-ui outline-none focus-visible:outline-none",
              align === "top" ? "origin-top" : "origin-center",
              className,
            )}
          >
            {children}
          </BaseDialog.Popup>
        </BaseDialog.Viewport>
      </BaseDialog.Portal>
    </BaseDialog.Root>
  );
}

export function DialogHeader({
  title,
  onClose,
  className,
}: {
  title: string;
  onClose: () => void;
  className?: string;
}) {
  return (
    <div className={cn("flex shrink-0 items-center justify-between pl-5 pr-3 pt-3 pb-2", className)}>
      <BaseDialog.Title className="text-title font-semibold">{title}</BaseDialog.Title>
      <IconButton label="Close" onClick={onClose}>
        <X />
      </IconButton>
    </div>
  );
}

export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel,
  onConfirm,
  onCancel,
  children,
}: {
  open: boolean;
  title: string;
  message: string;
  confirmLabel: string;
  onConfirm: () => void;
  onCancel: () => void;
  children?: ReactNode;
}) {
  const cancelRef = useRef<HTMLButtonElement>(null);

  return (
    <Dialog open={open} onClose={onCancel} initialFocus={cancelRef} testId="confirm-dialog" className="max-w-95 p-5">
      <BaseDialog.Title className="text-title font-semibold">{title}</BaseDialog.Title>
      <BaseDialog.Description className="mt-1 text-ui leading-5 text-muted-foreground">
        {message}
      </BaseDialog.Description>
      {children}
      <div className="mt-5 flex items-center justify-end gap-2">
        <Button ref={cancelRef} variant="secondary" size="md" onClick={onCancel}>
          Cancel
        </Button>
        <Button variant="destructive" size="md" onClick={onConfirm}>
          {confirmLabel}
        </Button>
      </div>
    </Dialog>
  );
}
