import { create } from "zustand";
import type { Attachment } from "@mino/proto";

const NO_ATTACHMENTS: PendingAttachment[] = [];

export interface PendingAttachment {
  id: string;
  name: string;
  previewUrl: string | null;
  uploaded: Attachment | null;
  uploadedAtMs?: number;
  file?: File;
  error?: string;
}

export type AttachmentsByKey = Record<string, PendingAttachment[]>;

export const attachmentStore = create<AttachmentsByKey>(() => ({}));

function update(key: string, change: (attachments: PendingAttachment[]) => PendingAttachment[]): void {
  attachmentStore.setState((byKey) => ({ [key]: change(byKey[key] ?? NO_ATTACHMENTS) }));
}

export function releasePreview({ previewUrl }: PendingAttachment): void {
  if (previewUrl) URL.revokeObjectURL(previewUrl);
}

export function useAttachments(key: string): PendingAttachment[] {
  return attachmentStore((byKey) => byKey[key] ?? NO_ATTACHMENTS);
}

export function getAttachments(key: string): PendingAttachment[] {
  return attachmentStore.getState()[key] ?? NO_ATTACHMENTS;
}

export function addPendingAttachments(key: string, added: PendingAttachment[]): void {
  update(key, (attachments) => [...attachments, ...added]);
}

export function changeAttachment(key: string, id: string, change: Partial<PendingAttachment>): void {
  update(key, (attachments) =>
    attachments.map((attachment) => (attachment.id === id ? { ...attachment, ...change } : attachment)),
  );
}

export function uploadedAttachment(uploaded: Attachment, uploadedAtMs: number): PendingAttachment {
  return { id: uploaded.id, name: uploaded.name, previewUrl: null, uploaded, uploadedAtMs };
}

export function restoreAttachments(key: string, returned: Attachment[]): void {
  const restored = returned.map((uploaded) => uploadedAttachment(uploaded, Date.now()));
  update(key, (attachments) => [...restored, ...attachments]);
}

export function removeAttachment(key: string, id: string): void {
  update(key, (attachments) => {
    attachments.filter((attachment) => attachment.id === id).forEach(releasePreview);
    return attachments.filter((attachment) => attachment.id !== id);
  });
}

export function clearAttachments(key: string): void {
  update(key, (attachments) => {
    attachments.forEach(releasePreview);
    return NO_ATTACHMENTS;
  });
}
