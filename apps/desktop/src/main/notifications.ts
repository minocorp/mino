import type { HostNotificationEvent } from "./host-manager";

export type NotificationReason = HostNotificationEvent["reason"];
export type NotificationPreferences = Record<NotificationReason, boolean>;

export const DEFAULT_NOTIFICATIONS: NotificationPreferences = { question: true, failed: true, finished: false };

const NOTIFICATION_TEXT: Record<NotificationReason, { label: string; body: string }> = {
  question: { label: "Question", body: "Waiting for your answer" },
  failed: { label: "Failed", body: "The turn failed and needs attention" },
  finished: { label: "Finished", body: "Agent finished its turn" },
};

export function describeNotification({ session, reason }: HostNotificationEvent): { title: string; body: string } {
  const { label, body } = NOTIFICATION_TEXT[reason];
  return { title: `${label} · ${session.title}`, body };
}
