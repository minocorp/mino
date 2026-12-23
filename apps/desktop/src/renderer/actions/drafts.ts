import type { Draft } from "@mino/proto";

import { restoreAttachments } from "@/state/attachments";
import { minoStore } from "@/state/store";

export function giveBackDraft(key: string, { text, attachments = [] }: Draft): void {
  if (text) minoStore.getState().giveBackDraft(key, { text });
  if (attachments.length > 0) restoreAttachments(key, attachments);
}
