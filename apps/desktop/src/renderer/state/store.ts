import { useStore } from "zustand";
import { createMinoStore, type MinoStoreState } from "@mino/state";

import { persistStore } from "./persistence";

export const minoStore = createMinoStore();

const saveDrafts = persistStore(minoStore, window.localStorage);
window.addEventListener("pagehide", saveDrafts);

export function useMino<T>(selector: (state: MinoStoreState) => T): T {
  return useStore(minoStore, selector);
}
