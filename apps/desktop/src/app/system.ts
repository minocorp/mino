import { invoke } from "@tauri-apps/api/core";
import { revealItemInDir } from "@tauri-apps/plugin-opener";

export const system = {
  startDaemon: () => invoke<void>("start_daemon"),
  restartDaemon: () => invoke<void>("restart_daemon"),
  showLogs: () => invoke<void>("show_logs"),
  reveal: (path: string) => revealItemInDir(path),
};
