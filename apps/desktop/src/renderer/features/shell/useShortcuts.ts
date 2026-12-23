import { useEffect } from "react";

import { runCommand } from "@/commands/commands";
import { matchShortcut } from "@/commands/shortcuts";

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
