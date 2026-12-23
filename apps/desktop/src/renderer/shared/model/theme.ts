import { useSyncExternalStore } from "react";

import {
  readSystemContrast,
  readSystemTheme,
  subscribeSystemContrast,
  subscribeSystemTheme,
  type ThemeName,
} from "@/shared/lib/theme";
import { useMino } from "./store";

export function useBaseTheme(): "dark" | "light" {
  const preference = useMino((s) => s.theme);
  const system = useSyncExternalStore(subscribeSystemTheme, readSystemTheme);
  return preference === "system" ? system : preference;
}

export function useThemeName(): ThemeName {
  const base = useBaseTheme();
  const isChosen = useMino((s) => s.highContrast);
  const isSystemWide = useSyncExternalStore(subscribeSystemContrast, readSystemContrast);
  return isChosen || isSystemWide ? `${base}-hc` : base;
}
