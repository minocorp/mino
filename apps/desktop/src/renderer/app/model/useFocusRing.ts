import { useLayoutEffect } from "react";

function setFocusRing(isShown: boolean): void {
  document.documentElement.dataset.focusRing = isShown ? "on" : "off";
}

function isTyping({ key }: KeyboardEvent): boolean {
  return key.length === 1 && key !== " ";
}

export function useFocusRing(): void {
  useLayoutEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Tab" && !event.defaultPrevented) setFocusRing(true);
      else if (isTyping(event)) setFocusRing(false);
    };
    const hideRing = () => setFocusRing(false);
    hideRing();
    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("pointerdown", hideRing, true);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("pointerdown", hideRing, true);
    };
  }, []);
}
