import { useEffect } from "react";
import { openUrl } from "@tauri-apps/plugin-opener";

export function useWindowLinks(): void {
  useEffect(() => {
    const openOutside = (event: MouseEvent) => {
      const link = event.target instanceof Element ? event.target.closest("a") : null;
      if (link) {
        event.preventDefault();
        void openUrl(link.href);
      }
    };
    const ignoreDrop = (event: DragEvent) => event.preventDefault();

    document.addEventListener("click", openOutside);
    window.addEventListener("dragover", ignoreDrop);
    window.addEventListener("drop", ignoreDrop);
    return () => {
      document.removeEventListener("click", openOutside);
      window.removeEventListener("dragover", ignoreDrop);
      window.removeEventListener("drop", ignoreDrop);
    };
  }, []);
}
