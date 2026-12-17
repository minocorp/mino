import { useEffect, useState } from "react";

import { LOCAL_HOST, type Hosts, type Status } from "@mino/client";

export function useStatus(hosts: Hosts): Status | null {
  const [status, setStatus] = useState<Status | null>(null);

  useEffect(() => {
    const link = hosts.link(LOCAL_HOST);
    const stopStatus = link.subscribe<Status>("daemon", setStatus);
    const stopState = link.onState((state) => {
      if (state === "offline") {
        setStatus(null);
      }
    });
    return () => {
      stopStatus();
      stopState();
    };
  }, [hosts]);

  return status;
}
