import { useMino } from "./store";

export function useIsConnected(host: string | null): boolean {
  return useMino((s) => s.hosts.some(({ id, state }) => id === host && state === "connected"));
}
