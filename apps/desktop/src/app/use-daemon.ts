import { useEffect, useState } from "react";

import { HostLink, tauriLink, type LinkState, type Status } from "@mino/client";

import { version } from "../../package.json";

export type Daemon = {
  state: LinkState;
  status: Status | null;
};

const host = new HostLink("local", tauriLink, { name: "mino-desktop", version });

import.meta.hot?.dispose(() => host.dispose());

export function useDaemon(): Daemon {
  const [state, setState] = useState<LinkState>(host.state);
  const [status, setStatus] = useState<Status | null>(null);

  useEffect(() => {
    const stopState = host.onState(setState);
    const stopStatus = host.subscribe<Status>("daemon", setStatus);
    return () => {
      stopState();
      stopStatus();
    };
  }, []);

  return { state, status: state === "connected" ? status : null };
}
