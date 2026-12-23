import type { Attachment } from "@mino/proto";

import {
  type AttachmentsByKey,
  attachmentStore,
  type PendingAttachment,
  releasePreview,
  uploadedAttachment,
} from "./attachments";

const ATTACHMENTS_KEY = "mino-desktop-attachments-v1";
const DAY_MS = 24 * 60 * 60 * 1000;
const KEPT_BY_DAEMON_MS = 14 * DAY_MS;
const KEPT_MS = KEPT_BY_DAEMON_MS - DAY_MS;

interface SavedAttachment {
  uploaded: Attachment;
  uploadedAtMs: number;
}

type Saved = Record<string, SavedAttachment[]>;

function read(storage: Storage): Saved {
  try {
    const saved = JSON.parse(storage.getItem(ATTACHMENTS_KEY) ?? "{}") as Saved;
    const oldestKept = Date.now() - KEPT_MS;
    const fresh = Object.entries(saved).map(
      ([key, list]) => [key, list.filter(({ uploadedAtMs }) => uploadedAtMs > oldestKept)] as const,
    );
    return Object.fromEntries(fresh.filter(([, list]) => list.length > 0));
  } catch {
    return {};
  }
}

function write(storage: Storage, saved: Saved): void {
  try {
    storage.setItem(ATTACHMENTS_KEY, JSON.stringify(saved));
  } catch (error) {
    console.warn(`Could not save ${ATTACHMENTS_KEY}`, error);
  }
}

function savedFrom(attachments: PendingAttachment[]): SavedAttachment[] {
  return attachments.flatMap(({ uploaded, uploadedAtMs }) =>
    uploaded ? [{ uploaded, uploadedAtMs: uploadedAtMs ?? Date.now() }] : [],
  );
}

function hasSameUploads(saved: SavedAttachment[], attachments: PendingAttachment[]): boolean {
  const ids = (list: SavedAttachment[]) => list.map(({ uploaded }) => uploaded.id).join();
  return ids(saved) === ids(savedFrom(attachments));
}

function adoptSaved(saved: SavedAttachment[], attachments: PendingAttachment[]): PendingAttachment[] {
  const known = new Map(attachments.map((attachment) => [attachment.uploaded?.id, attachment]));
  const kept = saved.map(
    ({ uploaded, uploadedAtMs }) => known.get(uploaded.id) ?? uploadedAttachment(uploaded, uploadedAtMs),
  );
  attachments.filter((attachment) => attachment.uploaded && !kept.includes(attachment)).forEach(releasePreview);
  return [...kept, ...attachments.filter(({ uploaded }) => !uploaded)];
}

export function persistAttachments(storage: Storage): (event: Pick<StorageEvent, "key">) => void {
  let isAdopting = false;

  const adopt = () => {
    const saved = read(storage);
    const current = attachmentStore.getState();
    const next: AttachmentsByKey = {};
    for (const key of Object.keys({ ...current, ...saved })) {
      const list = saved[key] ?? [];
      const attachments = current[key] ?? [];
      next[key] = hasSameUploads(list, attachments) ? attachments : adoptSaved(list, attachments);
    }
    isAdopting = true;
    attachmentStore.setState(next);
    isAdopting = false;
  };

  adopt();
  attachmentStore.subscribe((state, previous) => {
    if (isAdopting) return;
    const changed = Object.keys(state).filter(
      (key) => !hasSameUploads(savedFrom(previous[key] ?? []), state[key] ?? []),
    );
    if (changed.length === 0) return;
    const saved = read(storage);
    for (const key of changed) {
      const list = savedFrom(state[key] ?? []);
      if (list.length > 0) saved[key] = list;
      else delete saved[key];
    }
    write(storage, saved);
  });
  return ({ key }) => {
    if (key === ATTACHMENTS_KEY) adopt();
  };
}
