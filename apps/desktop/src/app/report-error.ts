import { invoke } from "@tauri-apps/api/core";

export function reportError(error: unknown): void {
  console.error(error);
  const message = error instanceof Error ? (error.stack ?? `${error.name}: ${error.message}`) : String(error);
  invoke("log_error", { message }).catch(() => undefined);
}

export function watchErrors(): void {
  window.addEventListener("error", (event) => reportError(event.error ?? event.message));
  window.addEventListener("unhandledrejection", (event) => reportError(event.reason));
}
