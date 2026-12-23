import { useStore } from "zustand";
import { createMinoStore, type MinoStoreState } from "@mino/state";

import { persistStore } from "./persistence";

export const minoStore = createMinoStore();

const { saveDrafts, handleStorage } = persistStore(minoStore, window.localStorage);
window.addEventListener("pagehide", saveDrafts);
window.addEventListener("storage", handleStorage);

export function useMino<T>(selector: (state: MinoStoreState) => T): T {
  return useStore(minoStore, selector);
}
