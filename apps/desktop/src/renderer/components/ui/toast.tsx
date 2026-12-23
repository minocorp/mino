import { CircleAlert, X } from "lucide-react";

import { dismissToast, type Toast, useToasts } from "@/state/toasts";
import { Button, IconButton } from "./button";

export function ToastStack({ rightInset }: { rightInset: number }) {
  const toasts = useToasts((s) => s.toasts);
  return (
    <div
      role="status"
      style={{ right: rightInset }}
      className="pointer-events-none absolute top-3 left-0 z-60 flex flex-col-reverse items-center gap-2 px-3"
    >
      {toasts.map((toast) => (
        <ToastCard key={toast.id} toast={toast} />
      ))}
    </div>
  );
}

function ToastCard({ toast: { id, title, detail, tone, action } }: { toast: Toast }) {
  const runAction = () => {
    action?.run();
    dismissToast(id);
  };

  return (
    <div className="popup pointer-events-auto flex w-85 max-w-full animate-toast items-start gap-2.5 py-2.5 pr-2 pl-3.5">
      {tone === "error" && <CircleAlert className="mt-0.75 size-4 shrink-0 text-destructive" />}
      <div className="min-w-0 flex-1 py-0.5 break-words">
        <div className="font-medium">{title}</div>
        {detail && <div className="mt-0.5 text-label text-muted-foreground">{detail}</div>}
      </div>
      {action && (
        <Button variant="secondary" size="xs" onClick={runAction}>
          {action.label}
        </Button>
      )}
      <IconButton label="Dismiss" size="sm" onClick={() => dismissToast(id)}>
        <X />
      </IconButton>
    </div>
  );
}
