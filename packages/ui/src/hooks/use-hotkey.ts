import { useEffect, useEffectEvent } from "react";

import { isHotkey } from "@mino/ui/lib/hotkey";

export function useHotkey(key: string, onPress: (() => void) | null): void {
  const press = useEffectEvent(() => onPress?.());
  const isActive = onPress !== null;

  useEffect(() => {
    if (!isActive) {
      return;
    }
    const listen = (event: KeyboardEvent) => {
      if (!event.defaultPrevented && isHotkey(event, key)) {
        event.preventDefault();
        press();
      }
    };
    window.addEventListener("keydown", listen);
    return () => window.removeEventListener("keydown", listen);
  }, [key, isActive]);
}
