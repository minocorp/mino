import { invoke } from "@tauri-apps/api/core";

export type StatusResult = {
  version: string;
  pid: number;
  clients: number;
  uptime_secs: number;
};

export function fetchDaemonStatus(): Promise<StatusResult | null> {
  return invoke<StatusResult | null>("daemon_status");
}

export function stopDaemon(): Promise<void> {
  return invoke<void>("daemon_stop");
}
