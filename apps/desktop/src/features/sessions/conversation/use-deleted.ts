import { useEffect, useRef } from "react";

import type { FoundSession } from "../use-workspace";

export function useDeleted(found: FoundSession | null, onDeleted: () => void) {
  const wasFound = useRef(false);

  useEffect(() => {
    if (found) {
      wasFound.current = true;
    } else if (wasFound.current) {
      wasFound.current = false;
      onDeleted();
    }
  }, [found, onDeleted]);
}
