export type Platform = "mac" | "other";

type KeyPress = Pick<KeyboardEvent, "key" | "code" | "metaKey" | "ctrlKey" | "altKey" | "shiftKey">;

const PRINTABLE = /^[ -~]$/;
const CODE_KEYS: Readonly<Record<string, string>> = { Comma: ",", Period: ".", Slash: "/" };

export const platform: Platform =
  typeof navigator !== "undefined" && navigator.userAgent.includes("Mac") ? "mac" : "other";

export function isHotkey(event: KeyPress, key: string, on: Platform = platform): boolean {
  const hasCommand = on === "mac" ? event.metaKey && !event.ctrlKey : event.ctrlKey && !event.metaKey;
  return hasCommand && !event.altKey && !event.shiftKey && keyOf(event) === key;
}

export function hotkeyLabel(key: string, on: Platform = platform): string {
  const shown = key.toUpperCase();
  return on === "mac" ? `⌘${shown}` : `Ctrl+${shown}`;
}

function keyOf({ key, code }: KeyPress): string {
  if (PRINTABLE.test(key)) {
    return key.toLowerCase();
  }
  return CODE_KEYS[code] ?? code.replace(/^Key/, "").toLowerCase();
}
