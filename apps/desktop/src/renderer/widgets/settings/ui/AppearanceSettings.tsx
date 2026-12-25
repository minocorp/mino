import type { ThemePreference, ViewDensity } from "@mino/state";

import { Switch } from "@mino/ui/components/switch";
import { bridgeSync } from "@/shared/api/bridge";
import { editorName, EXTERNAL_EDITORS } from "@/shared/config/editors";
import { minoStore, useMino } from "@/shared/model/store";
import { Segmented } from "@/shared/ui/Segmented";
import { SettingField, SettingGroup } from "./SettingGroup";

const THEMES: Array<{ value: ThemePreference; label: string }> = [
  { value: "system", label: "System" },
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
];

const DENSITIES: Array<{ value: ViewDensity; label: string }> = [
  { value: "summary", label: "Summary" },
  { value: "normal", label: "Normal" },
  { value: "verbose", label: "Verbose" },
];

const NOTIFICATIONS = [
  { key: "notifyOnQuestion", title: "When a session asks a question" },
  { key: "notifyOnFailed", title: "When a session fails" },
  { key: "notifyOnFinished", title: "When a session finishes" },
] as const;

export function AppearanceSettings() {
  const theme = useMino((s) => s.theme);
  const isHighContrast = useMino((s) => s.highContrast);
  const density = useMino((s) => s.density);
  const editor = useMino((s) => s.externalEditor);
  const { platform } = bridgeSync();
  const editors = EXTERNAL_EDITORS.map((value) => ({ value, label: editorName(value, platform) }));
  const { setTheme, setHighContrast, setDensity, setExternalEditor } = minoStore.getState();

  return (
    <>
      <SettingGroup>
        <SettingField title="Theme">
          <Segmented ariaLabel="Theme" value={theme} options={THEMES} onChange={setTheme} />
        </SettingField>
        <SettingField title="High contrast" detail="Stronger text and lines">
          <Switch aria-label="High contrast" checked={isHighContrast} onCheckedChange={setHighContrast} />
        </SettingField>
        <SettingField title="Transcript density">
          <Segmented ariaLabel="Transcript density" value={density} options={DENSITIES} onChange={setDensity} />
        </SettingField>
        <SettingField title="External editor">
          <Segmented ariaLabel="External editor" value={editor} options={editors} onChange={setExternalEditor} />
        </SettingField>
      </SettingGroup>
      <SettingGroup title="Notifications">
        {NOTIFICATIONS.map(({ key, title }) => (
          <NotificationField key={key} preference={key} title={title} />
        ))}
      </SettingGroup>
    </>
  );
}

function NotificationField({
  preference,
  title,
}: {
  preference: (typeof NOTIFICATIONS)[number]["key"];
  title: string;
}) {
  const isOn = useMino((s) => s[preference]);
  return (
    <SettingField title={title}>
      <Switch
        aria-label={title}
        checked={isOn}
        onCheckedChange={(checked) => minoStore.getState().setNotificationPref(preference, checked)}
      />
    </SettingField>
  );
}
