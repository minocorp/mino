import { Trash2 } from "lucide-react";
import { type FormEvent, useState } from "react";
import type { LinkState } from "@mino/client";

import { Button } from "@mino/ui/components/button";
import { Input } from "@mino/ui/components/input";
import { bridgeSync } from "@/shared/api/bridge";
import { showError } from "@/shared/lib/toast";
import { useMino } from "@/shared/model/store";
import { IconButton } from "@/shared/ui/IconButton";
import { SettingField, SettingGroup } from "./SettingGroup";

const LINK_LABELS: Record<LinkState, string> = {
  connected: "Connected",
  connecting: "Connecting…",
  offline: "Offline",
};

export function RemoteHosts() {
  const hosts = useMino((s) => s.hosts);
  return (
    <SettingGroup title="Remote Hosts">
      {hosts
        .filter((host) => !host.isLocal)
        .map(({ id, name, address, state }) => (
          <SettingField
            key={id}
            title={name}
            detail={address && address !== name ? `${address} · ${LINK_LABELS[state]}` : LINK_LABELS[state]}
          >
            <IconButton
              label={`Remove ${name}`}
              onClick={() => void bridgeSync().removeRemoteHost(id).catch(showError)}
            >
              <Trash2 />
            </IconButton>
          </SettingField>
        ))}
      <AddHostForm />
    </SettingGroup>
  );
}

function AddHostForm() {
  const [address, setAddress] = useState("");

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    try {
      await bridgeSync().addRemoteHost(address.trim());
      setAddress("");
    } catch (error) {
      showError(error);
    }
  };

  return (
    <form onSubmit={(event) => void handleSubmit(event)} className="flex items-center gap-2 p-2.5">
      <Input
        value={address}
        onChange={(event) => setAddress(event.target.value)}
        placeholder="Tailscale name or IP, such as mac or 100.64.0.12"
        aria-label="Tailscale name or IP"
        className="flex-1"
      />
      <Button type="submit" disabled={!address.trim()}>
        Add
      </Button>
    </form>
  );
}
