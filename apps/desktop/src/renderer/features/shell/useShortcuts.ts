import { useEffect } from "react";

import { bridgeSync } from "@/client/bridge";
import { runCommand } from "@/commands/commands";
import { matchShortcut } from "@/commands/shortcuts";
import { freezeNumbers, releaseNumbers } from "@/state/sidebar";

function isCommandKey({ key }: KeyboardEvent): boolean {
  return key === (bridgeSync().platform === "darwin" ? "Meta" : "Control");
}

export function useShortcuts(): void {
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (isCommandKey(event) && !event.repeat) freezeNumbers();
      const command = matchShortcut(event);
      if (!command) return;
      event.preventDefault();
      runCommand(command);
    };
    const handleKeyUp = (event: KeyboardEvent) => {
      if (isCommandKey(event)) releaseNumbers();
    };
    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("keyup", handleKeyUp);
    window.addEventListener("blur", releaseNumbers);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("keyup", handleKeyUp);
      window.removeEventListener("blur", releaseNumbers);
    };
  }, []);
}
