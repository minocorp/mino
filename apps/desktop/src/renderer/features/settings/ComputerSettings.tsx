import { useState } from "react";

import { runCommand } from "@/commands/commands";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/dialog";
import { Spinner } from "@/components/ui/status";
import { Switch } from "@/components/ui/switch";
import { formatCount } from "@/lib/format";
import { useMino } from "@/state/store";
import { RemoteHosts } from "./RemoteHosts";
import { SettingField, SettingGroup } from "./SettingGroup";
import { useLocalMachine } from "./useLocalMachine";

export function ComputerSettings() {
  const machine = useLocalMachine();
  const { status, settings, isBusy, isServing } = machine;
  const workingCount = useMino(
    (s) => s.hosts.find((host) => host.isLocal)?.sessions.filter(({ status }) => status === "working").length ?? 0,
  );
  const [isConfirming, setIsConfirming] = useState(false);

  const handleDaemon = () => {
    if (!status) void machine.startDaemon();
    else if (workingCount > 0) setIsConfirming(true);
    else void machine.restartDaemon();
  };

  const confirmRestart = () => {
    setIsConfirming(false);
    void machine.restartDaemon();
  };

  return (
    <>
      <SettingGroup>
        <SettingField
          title="Daemon"
          detail={status ? `Running · PID ${status.pid} · v${status.version}` : "Not running"}
        >
          <Button variant="secondary" disabled={isBusy} onClick={handleDaemon}>
            {isBusy && <Spinner />}
            {status ? "Restart" : "Start"}
          </Button>
        </SettingField>
        <SettingField
          title="Remote access"
          detail={isServing ? "Accepting connections on your tailnet" : "Reach this computer over Tailscale"}
        >
          <Switch
            ariaLabel="Remote access"
            checked={isServing}
            disabled={!status}
            onCheckedChange={() => void machine.toggleServing()}
          />
        </SettingField>
        <SettingField title="Keep awake" detail="Prevent sleep while an agent is working">
          <Switch
            ariaLabel="Keep awake"
            checked={settings?.keep_awake ?? false}
            disabled={!settings}
            onCheckedChange={(keep_awake) => void machine.updateSettings({ keep_awake })}
          />
        </SettingField>
        <SettingField title="Start at login" detail="Run the daemon in the background">
          <Switch
            ariaLabel="Start at login"
            checked={settings?.start_at_login ?? false}
            disabled={!settings}
            onCheckedChange={(start_at_login) => void machine.updateSettings({ start_at_login })}
          />
        </SettingField>
        <SettingField title="Logs">
          <Button variant="secondary" disabled={!machine.logFile} onClick={() => runCommand("show-logs")}>
            Show Logs
          </Button>
        </SettingField>
      </SettingGroup>
      <RemoteHosts />
      <ConfirmDialog
        open={isConfirming}
        title="Restart Daemon?"
        message={`This interrupts ${formatCount(workingCount, "working session")}.`}
        confirmLabel="Restart"
        onCancel={() => setIsConfirming(false)}
        onConfirm={confirmRestart}
      />
    </>
  );
}
