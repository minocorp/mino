const SESSION_NUMBERS = [1, 2, 3, 4, 5, 6, 7, 8, 9] as const;

type SessionNumber = (typeof SESSION_NUMBERS)[number];

export function sessionCommands<T>(valueOf: (number: SessionNumber) => T) {
  const entries = SESSION_NUMBERS.map((number) => [`open-session-${number}`, valueOf(number)]);
  return Object.fromEntries(entries) as Record<`open-session-${SessionNumber}`, T>;
}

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
  ...sessionCommands((number) => `⌘${number}`),
} as const;

export type ShortcutCommand = keyof typeof SHORTCUTS;

type KeyPress = Pick<KeyboardEvent, "key" | "metaKey" | "ctrlKey" | "shiftKey">;

export function matchShortcut({ key, metaKey, ctrlKey, shiftKey }: KeyPress): ShortcutCommand | null {
  if (!metaKey && !ctrlKey) return null;
  const pressed = `${shiftKey ? "⇧" : ""}⌘${key === "Enter" ? "↩" : key.toUpperCase()}`;
  const commands = Object.keys(SHORTCUTS) as ShortcutCommand[];
  return commands.find((command) => SHORTCUTS[command] === pressed) ?? null;
}
