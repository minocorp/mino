import type { Session } from "@mino/proto";

import type { HostNotificationEvent } from "./host-manager";

export type NotificationReason = "question" | "failed" | "finished";
export type NotificationPreferences = Record<NotificationReason, boolean>;

export const DEFAULT_NOTIFICATIONS: NotificationPreferences = { question: true, failed: true, finished: true };

const MAX_BODY_LENGTH = 180;

const LABELS: Record<NotificationReason, string> = { question: "Question", failed: "Failed", finished: "Finished" };
const FALLBACK_BODIES: Record<NotificationReason, string> = {
  question: "Waiting for your answer",
  failed: "The turn failed and needs attention",
  finished: "Agent finished its turn",
};

function describeLatest({ latest }: Session, reason: NotificationReason): string {
  if (reason === "question" && latest?.kind === "question") return latest.questions[0]?.text ?? "";
  if (reason === "failed" && latest?.kind === "failure") return latest.message;
  if (reason === "finished" && latest?.kind === "reply") return latest.text;
  return "";
}

function asPlainLine(markdown: string): string {
  const text = markdown
    .replaceAll(/```[^\n]*\n?|`/g, "")
    .replaceAll(/!?\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replaceAll(/^\s*(?:#{1,6}|>|[-*+])\s+/gm, "")
    .replaceAll(/(\*\*|__)(.+?)\1/g, "$2")
    .replaceAll(/\s+/g, " ")
    .trim();
  return text.length > MAX_BODY_LENGTH ? `${text.slice(0, MAX_BODY_LENGTH - 1).trimEnd()}…` : text;
}

export function describeNotification({ session, reason }: HostNotificationEvent): { title: string; body: string } {
  const body = asPlainLine(describeLatest(session, reason)) || FALLBACK_BODIES[reason];
  return { title: `${LABELS[reason]} · ${session.title}`, body };
}

export function reasonToNotify(previous: Session, next: Session): NotificationReason | null {
  if (previous.status === next.status) return null;
  if (next.status === "question" || next.status === "failed") return next.status;
  return previous.status === "working" && next.status === "idle" && next.is_unread ? "finished" : null;
}

export function isNotificationStale(reason: NotificationReason, session: Session | undefined): boolean {
  if (!session || session.is_archived) return true;
  return reason === "question" ? session.status !== "question" : !session.is_unread || session.status === "working";
}
