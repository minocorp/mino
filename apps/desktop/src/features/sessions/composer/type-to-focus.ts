type KeyPress = Pick<KeyboardEvent, "key" | "metaKey" | "ctrlKey" | "altKey" | "isComposing" | "defaultPrevented">;

const DIGIT = /^[0-9]$/;

export function startsTyping(event: KeyPress, isTakingDigits: boolean): boolean {
  if (event.defaultPrevented || event.isComposing || event.metaKey || event.ctrlKey || event.altKey) {
    return false;
  }
  if (event.key.length !== 1 || event.key === " ") {
    return false;
  }
  return !(isTakingDigits && DIGIT.test(event.key));
}

export function isFreeTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) {
    return true;
  }
  if (target.isContentEditable || target.closest("input, textarea, select, [role=dialog], [role=menu], [role=listbox]")) {
    return false;
  }
  return true;
}
