import { create } from "zustand";

import { errorMessage } from "@/lib/errors";

const LIFETIME_MS = 6000;
const MAX_VISIBLE = 4;

export interface Toast {
  id: string;
  title: string;
  detail?: string;
  tone?: "default" | "error";
  action?: { label: string; run: () => void };
}

export const useToasts = create<{ toasts: Toast[] }>(() => ({ toasts: [] }));

export function dismissToast(id: string): void {
  useToasts.setState(({ toasts }) => ({ toasts: toasts.filter((toast) => toast.id !== id) }));
}

export function showToast(toast: Omit<Toast, "id">): void {
  const id = crypto.randomUUID();
  useToasts.setState(({ toasts }) => ({ toasts: [...toasts, { ...toast, id }].slice(-MAX_VISIBLE) }));
  setTimeout(() => dismissToast(id), LIFETIME_MS);
}

export function showError(error: unknown): void {
  showToast({ title: errorMessage(error), tone: "error" });
}
