import { useEffect, useState } from "react";

import { fetchDaemonStatus, type StatusResult } from "../lib/daemon";

export function useDaemonStatus(): StatusResult | null {
  const [status, setStatus] = useState<StatusResult | null>(null);

  useEffect(() => {
    const refresh = () => fetchDaemonStatus().then(setStatus).catch(() => setStatus(null));
    refresh();
    const timer = setInterval(refresh, 2000);
    return () => clearInterval(timer);
  }, []);

  return status;
}
