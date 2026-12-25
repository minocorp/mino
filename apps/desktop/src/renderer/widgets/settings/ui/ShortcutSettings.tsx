import { Kbd, KbdGroup } from "@mino/ui/components/kbd";
import { bridgeSync } from "@/shared/api/bridge";
import { SHORTCUTS, shortcutParts } from "@/shared/config/shortcuts";
import { SettingField, SettingGroup } from "./SettingGroup";

const GROUPS: Array<{ title: string; rows: Array<[label: string, keys: string | readonly string[]]> }> = [
  {
    title: "Sessions",
    rows: [
      ["New Session", SHORTCUTS["new-session"]],
      ["Search", SHORTCUTS["open-search"]],
      ["Go to Session", ["⌘", "1–9"]],
      ["Next Session Needing You", SHORTCUTS["next-needed"]],
      ["Stop Session", SHORTCUTS["stop-session"]],
      ["Add Project", SHORTCUTS["add-project"]],
    ],
  },
  {
    title: "Composer",
    rows: [
      ["Send Message", "↩"],
      ["Queue Message", "⌥↩"],
      ["New Line", "⇧↩"],
    ],
  },
  {
    title: "Window",
    rows: [
      ["Toggle Sidebar", SHORTCUTS["toggle-sidebar"]],
      ["Toggle Side Panel", SHORTCUTS["toggle-panel"]],
      ["Zoom In", "⌘+"],
      ["Zoom Out", "⌘−"],
      ["Actual Size", "⌘0"],
      ["New Terminal", SHORTCUTS["new-terminal"]],
      ["Find File", SHORTCUTS["find-file"]],
      ["Back", SHORTCUTS["nav-back"]],
      ["Forward", SHORTCUTS["nav-forward"]],
      ["Settings", SHORTCUTS["open-settings"]],
      ["Keyboard Shortcuts", SHORTCUTS["open-shortcuts"]],
    ],
  },
];

export function ShortcutSettings() {
  const { platform } = bridgeSync();
  return GROUPS.map(({ title, rows }) => (
    <SettingGroup key={title} title={title}>
      {rows.map(([label, keys]) => (
        <SettingField key={label} title={label}>
          <KbdGroup>
            {shortcutParts(keys, platform).map((key) => (
              <Kbd key={key}>{key}</Kbd>
            ))}
          </KbdGroup>
        </SettingField>
      ))}
    </SettingGroup>
  ));
}
