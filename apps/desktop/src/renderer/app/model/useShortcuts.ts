import { useEffect } from "react";

import { matchShortcut } from "@/shared/config/shortcuts";
import { runCommand } from "@/shared/model/commands";

export function useShortcuts(): void {
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      const command = matchShortcut(event);
      if (!command) return;
      event.preventDefault();
      runCommand(command);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);
}
