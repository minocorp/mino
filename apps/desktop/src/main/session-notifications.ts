import { Notification } from "electron";
import type { KnownHost } from "@mino/client";

import type { HostNotificationEvent } from "./host-manager";
import { describeNotification, isNotificationStale, type NotificationReason } from "./notifications";

interface ShownNotification {
  host: string;
  sessionId: string;
  reason: NotificationReason;
  note: Notification;
}

export class SessionNotifications {
  private readonly shown = new Map<string, ShownNotification>();

  constructor(private readonly onOpen: (target: { host: string; sessionId: string }) => void) {}

  show(event: HostNotificationEvent): void {
    if (!Notification.isSupported()) return;
    const { host, reason } = event;
    const sessionId = event.session.id;
    const key = `${host}:${sessionId}`;
    this.dismiss(key);
    const note = new Notification(describeNotification(event));
    note.on("click", () => {
      this.shown.delete(key);
      this.onOpen({ host, sessionId });
    });
    note.show();
    this.shown.set(key, { host, sessionId, reason, note });
  }

  dismissStale(hosts: KnownHost[]): void {
    for (const [key, { host, sessionId, reason }] of this.shown) {
      const owner = hosts.find(({ id }) => id === host);
      if (owner && owner.state !== "connected") continue;
      const session = owner?.sessions.find(({ id }) => id === sessionId);
      if (isNotificationStale(reason, session)) this.dismiss(key);
    }
  }

  private dismiss(key: string): void {
    this.shown.get(key)?.note.close();
    this.shown.delete(key);
  }
}
