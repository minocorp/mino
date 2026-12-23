import { create } from "zustand";

import type { UpdateState } from "../../../../main/updates";

export const useUpdate = create<{ update: UpdateState }>(() => ({ update: { kind: "current" } }));

export function setUpdate(update: UpdateState): void {
  useUpdate.setState({ update });
}
