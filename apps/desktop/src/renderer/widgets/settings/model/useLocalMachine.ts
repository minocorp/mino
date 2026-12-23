import { useCallback, useEffect, useState } from "react";
import type { MachineSettings } from "@mino/proto";

import { bridgeSync, rpc } from "@/shared/api/bridge";
import { showError } from "@/shared/lib/toast";
import { useMino } from "@/shared/model/store";

type Machine = Awaited<ReturnType<ReturnType<typeof bridgeSync>["machineStatus"]>>;

export function useLocalMachine() {
  const hosts = useMino((s) => s.hosts);
  const [machine, setMachine] = useState<Machine | null>(null);
  const [isBusy, setIsBusy] = useState(false);

  const refresh = useCallback(async () => setMachine(await bridgeSync().machineStatus("local")), []);

  useEffect(() => {
    refresh().catch(() => {});
  }, [refresh, hosts]);

  const run = async (work: () => Promise<unknown>) => {
    setIsBusy(true);
    try {
      await work();
      await refresh();
    } catch (error) {
      showError(error);
    } finally {
      setIsBusy(false);
    }
  };

  const isServing = machine?.status?.tailscale.state === "serving";

  return {
    status: machine?.status ?? null,
    settings: machine?.settings ?? null,
    logFile: machine?.logFile || null,
    isUpdateWaiting: machine?.isUpdateWaiting ?? false,
    isBusy,
    isServing,
    startDaemon: () => run(() => bridgeSync().startLocalDaemon()),
    restartDaemon: () => run(() => bridgeSync().restartLocalDaemon()),
    toggleServing: () =>
      run(() =>
        isServing ? rpc("local", "tailscale/disable", null) : rpc("local", "tailscale/enable", { owners: null }),
      ),
    updateSettings: (patch: Partial<MachineSettings>) => run(() => rpc("local", "settings/update", patch)),
  };
}
