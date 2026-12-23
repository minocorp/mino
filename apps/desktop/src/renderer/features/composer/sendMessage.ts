import type { Attachment, ModelChoice } from "@mino/proto";

import { rpc } from "@/client/bridge";
import { clearAttachments } from "@/state/attachments";
import { minoStore } from "@/state/store";
import { attachmentKeyOf, type ComposerTarget, composerKeyOf } from "./target";

export type Delivery = "steer" | "queue";

interface OutgoingMessage {
  text: string;
  attachments: Attachment[];
  choice: ModelChoice;
  delivery: Delivery;
}

export async function sendMessage(target: ComposerTarget, message: OutgoingMessage): Promise<void> {
  const { host } = target;
  const { text, attachments, choice, delivery } = message;
  const { model, effort } = choice;

  if (target.kind === "new") {
    const { projectId: project, checkout } = target;
    const { agent } = choice;
    const created = await rpc(host, "sessions/start", { project, checkout, agent, model, effort, text, attachments });
    clearAttachments(attachmentKeyOf(target));
    minoStore.getState().navigate({ kind: "session", host, sessionId: created.id });
    return;
  }

  await rpc(host, "sessions/send", { id: target.session.id, model, effort, delivery, text, attachments });
  clearAttachments(attachmentKeyOf(target));
  minoStore.getState().setDraftChoice(composerKeyOf(target), null);
}
