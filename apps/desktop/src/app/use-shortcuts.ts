import { useEffect, useEffectEvent } from "react";
import { listen } from "@tauri-apps/api/event";

import { useHotkey } from "@mino/ui/hooks/use-hotkey";

import type { View } from "./view";

export function useShortcuts(onView: (view: View) => void, onHelp: () => void): void {
  const openSettings = useEffectEvent(() => onView({ kind: "settings" }));

  useHotkey("n", () => onView({ kind: "new" }));
  useHotkey(",", () => onView({ kind: "settings" }));
  useHotkey("/", onHelp);

  useEffect(() => {
    const stopping = listen("open-settings", () => openSettings());
    return () => {
      void stopping.then((stop) => stop());
    };
  }, []);
}
