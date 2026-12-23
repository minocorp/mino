import { toast } from "@mino/ui/components/toast";
import { errorMessage } from "./errors";

const LIFETIME_MS = 6000;

interface ToastMessage {
  title: string;
  detail?: string;
  tone?: "default" | "error";
  action?: { label: string; run: () => void };
}

export function showToast({ title, detail, tone = "default", action }: ToastMessage): void {
  const id = toast.add({
    title,
    description: detail,
    type: tone,
    timeout: LIFETIME_MS,
    actionProps: action && {
      children: action.label,
      onClick: () => {
        action.run();
        toast.close(id);
      },
    },
  });
}

export function showError(error: unknown): void {
  showToast({ title: errorMessage(error), tone: "error" });
}
