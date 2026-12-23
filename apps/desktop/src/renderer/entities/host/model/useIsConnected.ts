import { useMino } from "@/shared/model/store";

export function useIsConnected(host: string | null): boolean {
  return useMino((s) => s.hosts.some(({ id, state }) => id === host && state === "connected"));
}
