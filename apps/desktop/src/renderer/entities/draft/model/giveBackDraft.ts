import type { Draft } from "@mino/proto";

import { minoStore } from "@/shared/model/store";
import { restoreAttachments } from "./attachments";

export function giveBackDraft(key: string, { text, attachments = [] }: Draft): void {
  if (text) minoStore.getState().giveBackDraft(key, { text });
  if (attachments.length > 0) restoreAttachments(key, attachments);
}
