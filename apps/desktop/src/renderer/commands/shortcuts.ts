export const SHORTCUTS = {
  "new-session": "⌘N",
  "open-search": "⌘K",
  "toggle-sidebar": "⌘B",
  "nav-back": "⌘[",
  "nav-forward": "⌘]",
  "toggle-panel": "⌘J",
  "new-terminal": "⌘T",
  "find-file": "⌘P",
  "add-project": "⇧⌘O",
  "next-needed": "⇧⌘↩",
  "stop-session": "⌘.",
  "open-settings": "⌘,",
  "open-shortcuts": "⌘/",
} as const;

export type ShortcutCommand = keyof typeof SHORTCUTS;

type KeyPress = Pick<KeyboardEvent, "key" | "metaKey" | "ctrlKey" | "shiftKey">;

export function matchShortcut({ key, metaKey, ctrlKey, shiftKey }: KeyPress): ShortcutCommand | null {
  if (!metaKey && !ctrlKey) return null;
  const pressed = `${shiftKey ? "⇧" : ""}⌘${key === "Enter" ? "↩" : key.toUpperCase()}`;
  const commands = Object.keys(SHORTCUTS) as ShortcutCommand[];
  return commands.find((command) => SHORTCUTS[command] === pressed) ?? null;
}
