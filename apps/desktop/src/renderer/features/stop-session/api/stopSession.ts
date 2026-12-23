import { sessionKey } from "@mino/state";

import { giveBackDraft } from "@/entities/draft";
import { rpc } from "@/shared/api/bridge";
import { showError } from "@/shared/lib/toast";

export async function stopSession({ host, id }: { host: string; id: string }): Promise<void> {
  try {
    const draft = await rpc(host, "sessions/stop", { id });
    if (draft) giveBackDraft(sessionKey(host, id), draft);
  } catch (error) {
    showError(error);
  }
}
