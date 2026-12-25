import { useMemo } from "react";

import { bridgeSync } from "@/shared/api/bridge";
import { formatShortcut, formatShortcutKeys } from "@/shared/config/shortcuts";
import { runCommand } from "@/shared/model/commands";
import { minoStore, useMino } from "@/shared/model/store";
import { useBaseTheme } from "@/shared/model/theme";
import type { PaletteCommand } from "./searchRows";

export function usePaletteCommands(): PaletteCommand[] {
  const diffMode = useMino((s) => s.diffMode);
  const theme = useBaseTheme();

  return useMemo(() => {
    const { setDiffMode, setTheme } = minoStore.getState();
    const { platform } = bridgeSync();
    return [
      { label: "New Session", keys: formatShortcut("new-session", platform), run: () => runCommand("new-session") },
      { label: "Add Project…", keys: formatShortcut("add-project", platform), run: () => runCommand("add-project") },
      diffMode === "unified"
        ? { label: "Show Split Diffs", run: () => setDiffMode("split") }
        : { label: "Show Unified Diffs", run: () => setDiffMode("unified") },
      theme === "dark"
        ? { label: "Use Light Theme", run: () => setTheme("light") }
        : { label: "Use Dark Theme", run: () => setTheme("dark") },
      { label: "Settings…", keys: formatShortcut("open-settings", platform), run: () => runCommand("open-settings") },
      { label: "New Window", keys: formatShortcutKeys("⇧⌘N", platform), run: () => void bridgeSync().newWindow() },
    ];
  }, [diffMode, theme]);
}
