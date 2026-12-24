import { useEffect, useEffectEvent } from "react";

const REFRESH_MS = 1000;
const REFRESHES_AFTER_END = 2;

export function useRefresh(
  refresh: () => Promise<boolean>,
  { isActive, isRunning }: { isActive: boolean; isRunning: boolean },
): void {
  const onRefresh = useEffectEvent(refresh);

  useEffect(() => {
    if (!isActive) return;
    let isCurrent = true;
    let remaining = isRunning ? Infinity : REFRESHES_AFTER_END;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const run = async () => {
      const canGoOn = await onRefresh();
      remaining -= 1;
      if (isCurrent && canGoOn && remaining > 0) timer = setTimeout(() => void run(), REFRESH_MS);
    };
    void run();

    return () => {
      isCurrent = false;
      clearTimeout(timer);
    };
  }, [isActive, isRunning]);
}
