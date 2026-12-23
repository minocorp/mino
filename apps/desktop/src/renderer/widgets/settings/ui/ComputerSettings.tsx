import { useState } from "react";

import { Button } from "@mino/ui/components/button";
import { Spinner } from "@mino/ui/components/spinner";
import { Switch } from "@mino/ui/components/switch";
import { bridgeSync } from "@/shared/api/bridge";
import { formatCount } from "@/shared/lib/format";
import { showError } from "@/shared/lib/toast";
import { runCommand } from "@/shared/model/commands";
import { useMino } from "@/shared/model/store";
import { ConfirmDialog } from "@/shared/ui/ConfirmDialog";
import { phoneAddress } from "../lib/phoneLink";
import type { ServingError } from "../lib/servingError";
import { useLocalMachine } from "../model/useLocalMachine";
import { ConnectPhone } from "./ConnectPhone";
import { RemoteHosts } from "./RemoteHosts";
import { SettingField, SettingGroup } from "./SettingGroup";
import { UpdateSettings } from "./UpdateSettings";

const TAILSCALE_DOWNLOAD = "https://tailscale.com/download";

function describeDaemon({ status, isUpdateWaiting }: ReturnType<typeof useLocalMachine>): string {
  if (!status) return "Not running";
  if (isUpdateWaiting) return `v${status.version} · Updates once agents finish and terminals are closed`;
  return `Running · PID ${status.pid} · v${status.version}`;
}

export function ComputerSettings() {
  const machine = useLocalMachine();
  const { status, settings, isBusy, isServing } = machine;
  const address = isServing ? phoneAddress(status?.tailscale.addresses ?? []) : null;
  const activeCount = useMino(
    (s) =>
      s.hosts
        .find((host) => host.isLocal)
        ?.sessions.filter(({ status }) => status === "working" || status === "question").length ?? 0,
  );
  const [isConfirming, setIsConfirming] = useState(false);

  const handleDaemon = () => {
    if (!status) void machine.startDaemon();
    else if (activeCount > 0) setIsConfirming(true);
    else void machine.restartDaemon();
  };

  const confirmRestart = () => {
    setIsConfirming(false);
    void machine.restartDaemon();
  };

  return (
    <>
      <SettingGroup title="App">
        <UpdateSettings />
        <SettingField title="Daemon" detail={describeDaemon(machine)}>
          <Button variant="secondary" size="sm" disabled={isBusy} onClick={handleDaemon}>
            {isBusy && <Spinner />}
            {status ? "Restart" : "Start"}
          </Button>
        </SettingField>
      </SettingGroup>
      <SettingGroup title="Connections">
        <SettingField
          title="Remote access"
          detail={isServing ? "Accepting connections on your tailnet" : "Reach this computer over Tailscale"}
          error={machine.servingError && <ServingProblem error={machine.servingError} />}
        >
          <Switch
            aria-label="Remote access"
            checked={isServing}
            disabled={!status || isBusy}
            onCheckedChange={() => void machine.toggleServing()}
          />
        </SettingField>
        {address && <ConnectPhone address={address} />}
      </SettingGroup>
      <SettingGroup title="Behavior">
        <SettingField title="Keep awake" detail="Prevent sleep while an agent is working">
          <Switch
            aria-label="Keep awake"
            checked={settings?.keep_awake ?? false}
            disabled={!settings}
            onCheckedChange={(keep_awake) => void machine.updateSettings({ keep_awake })}
          />
        </SettingField>
        <SettingField title="Start at login" detail="Run the daemon in the background">
          <Switch
            aria-label="Start at login"
            checked={settings?.start_at_login ?? false}
            disabled={!settings}
            onCheckedChange={(start_at_login) => void machine.updateSettings({ start_at_login })}
          />
        </SettingField>
        <SettingField title="Logs">
          <Button variant="secondary" size="sm" disabled={!machine.logFile} onClick={() => runCommand("show-logs")}>
            Show Logs
          </Button>
        </SettingField>
      </SettingGroup>
      <RemoteHosts />
      <ConfirmDialog
        open={isConfirming}
        title="Restart Daemon?"
        message={`This interrupts ${formatCount(activeCount, "active session")} and closes open terminals.`}
        confirmLabel="Restart"
        onCancel={() => setIsConfirming(false)}
        onConfirm={confirmRestart}
      />
    </>
  );
}

function ServingProblem({ error: { message, fix } }: { error: ServingError }) {
  const canOpen = fix === "open" && bridgeSync().platform !== "linux";
  return (
    <>
      {message}
      {fix === "install" && (
        <Button variant="link" size="xs" onClick={() => void bridgeSync().openExternal(TAILSCALE_DOWNLOAD)}>
          Get Tailscale
        </Button>
      )}
      {canOpen && (
        <Button variant="link" size="xs" onClick={() => void bridgeSync().openTailscale().catch(showError)}>
          Open Tailscale
        </Button>
      )}
    </>
  );
}
