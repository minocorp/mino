import type { QueuedMessage } from "@mino/proto";

import { formatCount } from "@/shared/lib/format";

export function queuedLabel({ text, attachments }: Pick<QueuedMessage, "text" | "attachments">): string {
  const trimmed = text.trim();
  if (trimmed) return trimmed;
  if (!attachments?.length) return "";
  if (attachments.length === 1) return attachments[0].name;
  return formatCount(attachments.length, "attachment");
}
