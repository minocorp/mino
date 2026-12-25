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

type KeyPress = Pick<KeyboardEvent, "key" | "metaKey" | "ctrlKey" | "shiftKey"> & { altKey?: boolean };

const NON_MAC_KEYS: Record<string, string> = {
  "⇧": "Shift",
  "⌘": "Ctrl",
  "⌥": "Alt",
  "↩": "Enter",
};

export function matchShortcut(
  { key, metaKey, ctrlKey, shiftKey, altKey = false }: KeyPress,
  platform = "darwin",
): ShortcutCommand | null {
  if (altKey) return null;
  const isMac = platform === "darwin";
  if (isMac ? !metaKey || ctrlKey : !ctrlKey || metaKey) return null;
  const pressed = `${shiftKey ? "⇧" : ""}⌘${key === "Enter" ? "↩" : key.toUpperCase()}`;
  const commands = Object.keys(SHORTCUTS) as ShortcutCommand[];
  return commands.find((command) => SHORTCUTS[command] === pressed) ?? null;
}

export function shortcutParts(keys: string | readonly string[], platform = "darwin"): string[] {
  const tokens = typeof keys === "string" ? [...keys] : [...keys];
  if (platform === "darwin") return tokens;
  return tokens.map((token) => NON_MAC_KEYS[token] ?? token);
}

export function formatShortcutKeys(keys: string, platform = "darwin"): string {
  const parts = shortcutParts(keys, platform);
  return platform === "darwin" ? parts.join("") : parts.join("+");
}

export function formatShortcut(command: ShortcutCommand, platform = "darwin"): string {
  return formatShortcutKeys(SHORTCUTS[command], platform);
}
