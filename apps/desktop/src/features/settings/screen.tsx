import type { ReactNode } from "react";

import type { Hosts } from "@mino/client";

import { RemoteAccessField } from "./remote-access-field";
import { useStatus } from "./use-status";

type SettingsScreenProps = {
  hosts: Hosts;
  leading: ReactNode;
};

export function SettingsScreen({ hosts, leading }: SettingsScreenProps) {
  const status = useStatus(hosts);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <header data-tauri-drag-region className="flex h-12 shrink-0 items-center gap-2 px-5">
        {leading}
        <h1 className="pointer-events-none text-sm font-medium">Settings</h1>
      </header>
      <div className="scrollbar-thin min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto w-full max-w-186 px-6 py-5">
          <RemoteAccessField hosts={hosts} tailscale={status?.tailscale ?? null} />
        </div>
      </div>
    </div>
  );
}
