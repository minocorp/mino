import { FileText, X } from "lucide-react";

import { Spinner } from "@/components/ui/status";
import type { PendingAttachment } from "@/state/attachments";

export function AttachmentStrip({
  attachments,
  onRemove,
}: {
  attachments: PendingAttachment[];
  onRemove: (id: string) => void;
}) {
  if (attachments.length === 0) return null;
  return (
    <div className="mino-scroll-none flex items-end gap-2 overflow-x-auto px-4 pt-4">
      {attachments.map((attachment) => (
        <div key={attachment.id} title={attachment.name} className="group/attachment relative shrink-0">
          {attachment.previewUrl ? <ImageTile {...attachment} /> : <FileTile {...attachment} />}
          <button
            type="button"
            aria-label={`Remove ${attachment.name}`}
            onClick={() => onRemove(attachment.id)}
            className="absolute -top-1.5 -right-1.5 flex size-4 cursor-pointer items-center justify-center rounded-full bg-primary text-primary-foreground opacity-0 transition-opacity group-hover/attachment:opacity-100 focus-visible:opacity-100"
          >
            <X className="size-2.5" />
          </button>
        </div>
      ))}
    </div>
  );
}

function ImageTile({ name, previewUrl, uploaded }: PendingAttachment) {
  return (
    <div className="relative size-12 overflow-hidden rounded-md bg-state-selected">
      <img src={previewUrl ?? undefined} alt={name} className="size-full object-cover" />
      <div className="absolute inset-0 rounded-md shadow-[inset_0_0_0_1px_var(--border)]" />
      {!uploaded && (
        <div className="absolute inset-0 flex items-center justify-center bg-scrim text-white">
          <Spinner />
        </div>
      )}
    </div>
  );
}

function FileTile({ name, uploaded }: PendingAttachment) {
  return (
    <div className="flex h-7 max-w-45 items-center gap-1.5 rounded-md bg-state-selected px-2 text-label">
      {uploaded ? <FileText className="size-3.5 shrink-0 text-muted-foreground" /> : <Spinner />}
      <span className="truncate">{name}</span>
    </div>
  );
}
