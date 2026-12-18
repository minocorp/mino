import type { ReactNode } from "react";

import {
  LOCAL_HOST,
  type Hosts,
  type MachineSettings,
  type Session,
  type SettingsChange,
  type Status,
} from "@mino/client";
import { FieldGroup, FieldLegend, FieldSeparator, FieldSet } from "@mino/ui/components/field";

import { ActionField } from "./action-field";
import { DaemonField } from "./daemon-field";
import { RemoteAccessField } from "./remote-access-field";
import { SettingSwitch } from "./setting-switch";
import type { SettingsSystem } from "./system";
import { ISOLATED_NOTE } from "./isolated-note";
import { ThemeField } from "./theme-field";
import { useLocalValue } from "./use-local-value";

type SettingsScreenProps = {
  hosts: Hosts;
  system: SettingsSystem;
  leading: ReactNode;
  onShowShortcuts: () => void;
};

export function SettingsScreen({ hosts, system, leading, onShowShortcuts }: SettingsScreenProps) {
  const status = useLocalValue<Status>(hosts, "daemon");
  const sessions = useLocalValue<Session[]>(hosts, "sessions");
  const settings = useLocalValue<MachineSettings>(hosts, "settings");
  const isIsolated = status?.is_isolated ?? false;
  const update = (change: SettingsChange) => hosts.link(LOCAL_HOST).updateSettings(change);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <header data-tauri-drag-region className="flex h-12 shrink-0 items-center gap-2 px-5">
        {leading}
        <h1 className="pointer-events-none text-sm font-medium">Settings</h1>
      </header>
      <div className="scrollbar-thin min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto flex w-full max-w-186 flex-col gap-6 px-6 py-5">
          <FieldSet>
            <FieldLegend>This computer</FieldLegend>
            <FieldGroup>
              <DaemonField status={status} sessions={sessions} system={system} />
              <RemoteAccessField hosts={hosts} tailscale={status?.tailscale ?? null} />
              <SettingSwitch
                id="keep-awake"
                label="Keep awake while agents work"
                description="This computer will not fall asleep while a session is working. The display can still turn off."
                isOn={settings?.keep_awake ?? null}
                onChange={(isOn) => update({ keep_awake: isOn })}
              />
              <SettingSwitch
                id="start-at-login"
                label="Start Mino when you log in"
                description={isIsolated ? ISOLATED_NOTE : "Sessions and remote access are ready before you open this app."}
                isOn={isIsolated ? null : (settings?.start_at_login ?? null)}
                onChange={(isOn) => update({ start_at_login: isOn })}
              />
            </FieldGroup>
          </FieldSet>
          <FieldSeparator />
          <FieldSet>
            <FieldLegend>Appearance</FieldLegend>
            <ThemeField />
          </FieldSet>
          <FieldSeparator />
          <FieldSet>
            <FieldLegend>Help</FieldLegend>
            <FieldGroup>
              <ActionField
                title="Keyboard shortcuts"
                description="Every key that does something in Mino."
                action="Show"
                onAction={onShowShortcuts}
              />
              <ActionField
                title="Logs"
                description="What Mino wrote down on this computer. Attach them when you report a problem."
                action="Show logs"
                onAction={system.showLogs}
              />
            </FieldGroup>
          </FieldSet>
        </div>
      </div>
    </div>
  );
}
