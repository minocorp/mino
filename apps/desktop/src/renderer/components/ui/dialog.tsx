import type { ReactNode } from "react";
import { useEffect } from "react";

import { cn } from "../../lib/utils";
import { Button } from "./button";

export function ModalOverlay({
  open,
  onClose,
  children,
  align = "center",
  scrimClass = "bg-black/45",
  testId,
}: {
  open: boolean;
  onClose: () => void;
  children: ReactNode;
  align?: "center" | "top";
  scrimClass?: string;
  testId?: string;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      data-testid={testId}
      onClick={onClose}
      className={cn(
        "fixed inset-0 z-50 flex justify-center px-6",
        align === "center" ? "items-center py-6" : "items-start pt-[88px]",
        scrimClass,
      )}
    >
      <div onClick={(e) => e.stopPropagation()} className="w-full flex justify-center">
        {children}
      </div>
    </div>
  );
}

export function AlertConfirmDialog({
  open,
  title,
  message,
  confirmLabel,
  destructive = true,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  message: string;
  confirmLabel: string;
  destructive?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <ModalOverlay open={open} onClose={onCancel} testId="confirm-dialog">
      <div className="w-full max-w-[380px] rounded-[12px] bg-popover border border-border shadow-[0_12px_28px_rgba(0,0,0,0.34)] p-5 space-y-4">
        <div className="space-y-1.5">
          <h2 className="text-[16px] leading-[22px] font-semibold text-foreground">{title}</h2>
          <p className="text-[13px] leading-[20px] text-muted-foreground">{message}</p>
        </div>
        <div className="flex items-center justify-end gap-2">
          <Button variant="outline" size="compact" onClick={onCancel}>
            Cancel
          </Button>
          <Button variant={destructive ? "destructive" : "inverted"} size="compact" onClick={onConfirm}>
            {confirmLabel}
          </Button>
        </div>
      </div>
    </ModalOverlay>
  );
}
