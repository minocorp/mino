import type { KeyboardEvent } from "react";

const COMPOSING_KEY = 229;

export function isComposing({ nativeEvent, keyCode }: KeyboardEvent): boolean {
  return nativeEvent.isComposing || keyCode === COMPOSING_KEY;
}
