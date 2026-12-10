import { useEffect, useState } from "react";

import { createClient, tauriTransport, type StatusResult } from "@mino/client";

const client = createClient(tauriTransport());

export function useDaemonStatus(): StatusResult | null {
  const [status, setStatus] = useState<StatusResult | null>(null);

  useEffect(() => {
    const refresh = () => client.status().then(setStatus).catch(() => setStatus(null));
    refresh();
    const timer = setInterval(refresh, 2000);
    return () => clearInterval(timer);
  }, []);

  return status;
}
