import type { UndoScope } from "@mino/proto";
import { sessionKey } from "@mino/state";

import { giveBackDraft } from "@/entities/draft";
import { rpc } from "@/shared/api/bridge";
import { errorMessage } from "@/shared/lib/errors";
import { showError, showToast } from "@/shared/lib/toast";
import { openOverlay } from "@/shared/model/overlay";
import { minoStore } from "@/shared/model/store";

export async function askToUndoEverything(session: { host: string; id: string }, turn: number): Promise<void> {
  try {
    const preview = await rpc(session.host, "sessions/undo/preview", { id: session.id, turn });
    openOverlay({ kind: "undoTurn", request: { session, turn, preview } });
  } catch (error) {
    if (!errorMessage(error).includes("unknown method")) return showError(error);
    showToast({
      title: "This computer runs an older Mino",
      detail: "Update Mino there to undo file changes.",
      tone: "error",
    });
  }
}

export async function undoTurn(
  { host, id }: { host: string; id: string },
  turn: number,
  scope: UndoScope,
): Promise<void> {
  try {
    const draft = await rpc(host, "sessions/undo", { id, turn, scope });
    if (draft) giveBackDraft(sessionKey(host, id), draft);
    minoStore.getState().stopReviewing();
  } catch (error) {
    showError(error);
  }
}
