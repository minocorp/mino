import { useState } from "react";
import type { MachineSettings } from "@mino/proto";

import { bridgeSync, rpc } from "@/shared/api/bridge";
import { errorMessage } from "@/shared/lib/errors";
import { showError } from "@/shared/lib/toast";
import { useMino } from "@/shared/model/store";
import { remoteAccessOf } from "../lib/remoteAccess";

export function useLocalMachine() {
  const host = useMino((s) => s.hosts.find(({ isLocal }) => isLocal));
  const [isBusy, setIsBusy] = useState(false);
  const [enableError, setEnableError] = useState<string | null>(null);
  const status = host?.status ?? null;

  const run = async (work: () => Promise<unknown>) => {
    setIsBusy(true);
    try {
      await work();
    } catch (error) {
      showError(error);
    } finally {
      setIsBusy(false);
    }
  };

  const enableRemoteAccess = async () => {
    setEnableError(null);
    try {
      await rpc("local", "tailscale/enable", { owners: null });
    } catch (error) {
      setEnableError(errorMessage(error));
    }
  };

  return {
    status,
    settings: host?.settings ?? null,
    remoteAccess: remoteAccessOf(status?.tailscale ?? null, enableError),
    isUpdateWaiting: host?.isUpdateWaiting ?? false,
    isBusy,
    startDaemon: () => run(() => bridgeSync().startLocalDaemon()),
    restartDaemon: () => run(() => bridgeSync().restartLocalDaemon()),
    setRemoteAccess: (isWanted: boolean) =>
      run(isWanted ? enableRemoteAccess : () => rpc("local", "tailscale/disable", null)),
    updateSettings: (patch: Partial<MachineSettings>) => run(() => rpc("local", "settings/update", patch)),
  };
}
