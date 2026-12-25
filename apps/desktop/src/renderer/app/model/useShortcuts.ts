import { useEffect } from "react";

import { bridgeSync } from "@/shared/api/bridge";
import { matchShortcut } from "@/shared/config/shortcuts";
import { runCommand } from "@/shared/model/commands";
import { freezeNumbers, releaseNumbers } from "@/widgets/sidebar";

function isCommandKey({ key }: KeyboardEvent): boolean {
  return key === (bridgeSync().platform === "darwin" ? "Meta" : "Control");
}

export function useShortcuts(): void {
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (isCommandKey(event) && !event.repeat) freezeNumbers();
      const command = matchShortcut(event, bridgeSync().platform);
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
