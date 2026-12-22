import { Button } from "./button";

export interface ToastAction {
  label: string;
  run: () => void;
}

export interface ToastItem {
  id: string;
  title: string;
  detail?: string;
  tone?: "default" | "error";
  action?: ToastAction;
}

export function ToastStack({
  items,
  onDismiss,
}: {
  items: ToastItem[];
  onDismiss: (id: string) => void;
}) {
  if (items.length === 0) return null;
  return (
    <div className="fixed bottom-4 right-4 z-50 flex flex-col items-end gap-2 pointer-events-none">
      {items.map((toast) => (
        <div
          key={toast.id}
          onClick={() => onDismiss(toast.id)}
          className="w-[356px] px-4 py-3 rounded-xl bg-popover border border-border shadow-[0_4px_12px_rgba(0,0,0,0.25)] flex items-center gap-3 pointer-events-auto cursor-pointer"
        >
          <div className="flex-1 min-w-0 space-y-0.5">
            <div
              className={`text-[14px] leading-[20px] font-medium ${
                toast.tone === "error" ? "text-destructive" : "text-foreground"
              }`}
            >
              {toast.title}
            </div>
            {toast.detail && (
              <div className="text-[13px] leading-[18px] text-muted-foreground break-words">
                {toast.detail}
              </div>
            )}
          </div>
          {toast.action && (
            <Button
              variant="outline"
              size="sm"
              onClick={(e) => {
                e.stopPropagation();
                toast.action?.run();
                onDismiss(toast.id);
              }}
            >
              {toast.action.label}
            </Button>
          )}
        </div>
      ))}
    </div>
  );
}
