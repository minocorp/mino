import { useSyncExternalStore } from "react";

import { readSystemTheme, subscribeSystemTheme, type ThemeName } from "@/shared/lib/theme";
import { useMino } from "./store";

export function useBaseTheme(): "dark" | "light" {
  const preference = useMino((s) => s.theme);
  const system = useSyncExternalStore(subscribeSystemTheme, readSystemTheme);
  return preference === "system" ? system : preference;
}

export function useThemeName(): ThemeName {
  const base = useBaseTheme();
  const isHighContrast = useMino((s) => s.highContrast);
  return isHighContrast ? `${base}-hc` : base;
}
