import { useMemo } from "react";

import { bridgeSync } from "@/shared/api/bridge";
import { SHORTCUTS } from "@/shared/config/shortcuts";
import { runCommand } from "@/shared/model/commands";
import { minoStore, useMino } from "@/shared/model/store";
import { useBaseTheme } from "@/shared/model/theme";
import type { PaletteCommand } from "./searchRows";

export function usePaletteCommands(): PaletteCommand[] {
  const diffMode = useMino((s) => s.diffMode);
  const theme = useBaseTheme();

  return useMemo(() => {
    const { setDiffMode, setTheme } = minoStore.getState();
    return [
      { label: "New Session", keys: SHORTCUTS["new-session"], run: () => runCommand("new-session") },
      { label: "Add Project…", keys: SHORTCUTS["add-project"], run: () => runCommand("add-project") },
      diffMode === "unified"
        ? { label: "Show Split Diffs", run: () => setDiffMode("split") }
        : { label: "Show Unified Diffs", run: () => setDiffMode("unified") },
      theme === "dark"
        ? { label: "Use Light Theme", run: () => setTheme("light") }
        : { label: "Use Dark Theme", run: () => setTheme("dark") },
      { label: "Settings…", keys: SHORTCUTS["open-settings"], run: () => runCommand("open-settings") },
      { label: "New Window", keys: "⇧⌘N", run: () => void bridgeSync().newWindow() },
    ];
  }, [diffMode, theme]);
}
