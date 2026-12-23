import { cn } from "cn";
import { CircleAlert } from "lucide-react";
import type { ReactNode } from "react";

import {
  Toast,
  toast,
  ToastAction,
  ToastClose,
  ToastContent,
  ToastDescription,
  ToastProvider,
  ToastTitle,
  ToastViewport,
  useToastManager,
} from "@mino/ui/components/toast";

const MAX_VISIBLE = 4;

const FROM_TOP = cn(
  "top-0 bottom-auto origin-top after:top-auto after:bottom-full",
  "[--offset-y:calc(var(--toast-offset-y)+var(--toast-index)*var(--gap)+var(--toast-swipe-movement-y))]",
  "[transform:translateX(var(--toast-swipe-movement-x))_translateY(calc(var(--toast-swipe-movement-y)+(var(--toast-index)*var(--peek))+(var(--shrink)*var(--height))))_scale(var(--scale))]",
  "data-starting-style:[transform:translateY(-150%)]",
  "[&[data-ending-style]:not([data-limited]):not([data-swipe-direction])]:[transform:translateY(-150%)]",
);

export function ToastRoot({ children }: { children: ReactNode }) {
  return (
    <ToastProvider toastManager={toast} limit={MAX_VISIBLE}>
      {children}
    </ToastProvider>
  );
}

export function ToastStack({ rightInset }: { rightInset: number }) {
  const { toasts } = useToastManager();
  return (
    <ToastViewport
      style={{ right: rightInset }}
      className="absolute inset-x-auto top-3 bottom-auto left-0 z-60 w-85 max-w-[calc(100%-1.5rem)] sm:left-0 sm:mx-auto sm:w-85"
    >
      {toasts.map((item) => (
        <Toast key={item.id} toast={item} swipeDirection={["up", "right"]} className={FROM_TOP}>
          <ToastContent className="gap-2.5 p-2.5 pl-3.5">
            {item.type === "error" && <CircleAlert className="size-4 shrink-0 text-destructive" />}
            <div className="min-w-0 flex-1 break-words">
              <ToastTitle />
              <ToastDescription className="text-xs" />
            </div>
            <ToastAction />
            <ToastClose aria-label="Dismiss" />
          </ToastContent>
        </Toast>
      ))}
    </ToastViewport>
  );
}
