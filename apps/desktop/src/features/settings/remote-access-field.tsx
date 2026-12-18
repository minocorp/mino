import { LOCAL_HOST, type Hosts, type TailscaleStatus } from "@mino/client";

import { SettingSwitch } from "./setting-switch";

type RemoteAccessFieldProps = {
  hosts: Hosts;
  tailscale: TailscaleStatus | null;
};

export function RemoteAccessField({ hosts, tailscale }: RemoteAccessFieldProps) {
  const change = (isWanted: boolean) => {
    const link = hosts.link(LOCAL_HOST);
    return isWanted ? link.enableTailscale() : link.disableTailscale();
  };

  return (
    <SettingSwitch
      id="remote-access"
      label="Use this computer from your other machines"
      description="Machines signed in to your Tailscale account can open and start sessions here."
      isOn={tailscale && tailscale.state !== "off"}
      error={tailscale?.error}
      onChange={change}
    />
  );
}
