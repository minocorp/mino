import { toast } from "@mino/ui/components/toast";
import { errorMessage } from "./errors";

const LIFETIME_MS = 6000;

interface ToastMessage {
  title: string;
  detail?: string;
  tone?: "default" | "error";
  action?: { label: string; run: () => void };
}

const shown = new Map<string, string>();

export function showToast({ title, detail, tone = "default", action }: ToastMessage): void {
  const key = [tone, title, detail].join("\n");
  const repeated = shown.get(key);
  if (repeated) toast.close(repeated);
  const id: string = toast.add({
    title,
    description: detail,
    type: tone,
    timeout: LIFETIME_MS,
    onRemove: () => {
      if (shown.get(key) === id) shown.delete(key);
    },
    actionProps: action && {
      children: action.label,
      onClick: () => {
        action.run();
        toast.close(id);
      },
    },
  });
  shown.set(key, id);
}

export function showError(error: unknown): void {
  showToast({ title: errorMessage(error), tone: "error" });
}
