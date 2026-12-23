import { create } from "zustand";
import type { Attachment } from "@mino/proto";

const NO_ATTACHMENTS: PendingAttachment[] = [];

export interface PendingAttachment {
  id: string;
  name: string;
  previewUrl: string | null;
  uploaded: Attachment | null;
}

const useAttachmentStore = create<Record<string, PendingAttachment[]>>(() => ({}));

function update(key: string, change: (attachments: PendingAttachment[]) => PendingAttachment[]): void {
  useAttachmentStore.setState((byKey) => ({ [key]: change(byKey[key] ?? NO_ATTACHMENTS) }));
}

function releasePreview({ previewUrl }: PendingAttachment): void {
  if (previewUrl) URL.revokeObjectURL(previewUrl);
}

export function useAttachments(key: string): PendingAttachment[] {
  return useAttachmentStore((byKey) => byKey[key] ?? NO_ATTACHMENTS);
}

export function getAttachments(key: string): PendingAttachment[] {
  return useAttachmentStore.getState()[key] ?? NO_ATTACHMENTS;
}

export function addPendingAttachment(key: string, attachment: PendingAttachment): void {
  update(key, (attachments) => [...attachments, attachment]);
}

export function completeAttachment(key: string, id: string, uploaded: Attachment): void {
  update(key, (attachments) =>
    attachments.map((attachment) => (attachment.id === id ? { ...attachment, uploaded } : attachment)),
  );
}

export function restoreAttachments(key: string, returned: Attachment[]): void {
  const restored = returned.map((uploaded) => ({ id: uploaded.id, name: uploaded.name, previewUrl: null, uploaded }));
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
