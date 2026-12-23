import { cn } from "cn";
import { CircleAlert, FileText, RotateCw, X } from "lucide-react";
import { useState } from "react";

import { Spinner } from "@mino/ui/components/spinner";
import type { PendingAttachment } from "@/entities/draft";
import { isShownImage, useUploadedImage } from "@/shared/api/uploadedImage";
import { formatCount } from "@/shared/lib/format";
import { ImageViewer } from "@/shared/ui/ImageViewer";

const REMOVE_BUTTON =
  "absolute -top-1.5 -right-1.5 flex size-4 cursor-pointer items-center justify-center rounded-full bg-primary text-primary-foreground opacity-0 transition-opacity after:absolute after:-inset-1 group-hover/attachment:opacity-100 focus-visible:opacity-100";
const FILE_TILE = "flex h-8 max-w-60 items-center gap-1.5 rounded-lg bg-state-selected px-2 text-xs";

interface TileProps {
  attachment: PendingAttachment;
  onRetry: (attachment: PendingAttachment) => void;
}

export function AttachmentStrip({
  host,
  attachments,
  onRemove,
  onRetry,
}: {
  host: string;
  attachments: PendingAttachment[];
  onRemove: (id: string) => void;
  onRetry: (attachment: PendingAttachment) => void;
}) {
  if (attachments.length === 0) return null;
  const failedCount = attachments.filter(({ error }) => error).length;
  return (
    <div className="px-4 pt-4">
      <div className="flex flex-wrap items-end gap-2">
        {attachments.map((attachment) => (
          <div key={attachment.id} data-testid="attachment" className="group/attachment relative max-w-full">
            <AttachmentTile host={host} attachment={attachment} onRetry={onRetry} />
            <button
              type="button"
              aria-label={`Remove ${attachment.name}`}
              onClick={() => onRemove(attachment.id)}
              className={REMOVE_BUTTON}
            >
              <X className="size-2.5" />
            </button>
          </div>
        ))}
      </div>
      {failedCount > 0 && (
        <p role="alert" className="pt-2 text-xs text-destructive">
          {formatCount(failedCount, "file")} didn’t upload. Retry or remove to send.
        </p>
      )}
    </div>
  );
}

function AttachmentTile({ host, attachment, onRetry }: TileProps & { host: string }) {
  const { previewUrl, uploaded } = attachment;
  const [isBroken, setIsBroken] = useState(false);
  const saved = !previewUrl && uploaded && isShownImage(uploaded.media_type) ? uploaded : null;
  const image = useUploadedImage(host, saved);
  const source = previewUrl ?? (image.state === "ready" ? image.url : null);
  const isImage = previewUrl !== null || (saved !== null && image.state !== "failed");

  if (!isImage || isBroken) return <FileTile attachment={attachment} onRetry={onRetry} />;
  return (
    <ImageTile attachment={attachment} source={source} onRetry={onRetry} onBreak={() => setIsBroken(true)} />
  );
}

function ImageTile({
  attachment,
  source,
  onRetry,
  onBreak,
}: TileProps & { source: string | null; onBreak: () => void }) {
  const [isViewing, setIsViewing] = useState(false);
  const { name, uploaded, error } = attachment;
  const isReady = uploaded && source;
  return (
    <>
      <button
        type="button"
        title={error ? `${name}\n${error}` : name}
        aria-label={error ? `Retry ${name}` : `View ${name}`}
        onClick={() => (error ? onRetry(attachment) : setIsViewing(true))}
        className="relative block size-14 cursor-pointer overflow-hidden rounded-lg bg-state-selected"
      >
        {source && <img src={source} alt="" onError={onBreak} className="size-full object-cover" />}
        <span
          className={cn(
            "absolute inset-0 rounded-lg",
            error ? "shadow-[inset_0_0_0_2px_var(--destructive)]" : "shadow-[inset_0_0_0_1px_var(--border)]",
          )}
        />
        {!isReady && (
          <span className="absolute inset-0 flex items-center justify-center bg-scrim text-white">
            {error ? <RotateCw className="size-4" /> : <Spinner />}
          </span>
        )}
      </button>
      <ImageViewer source={isViewing ? source : null} name={name} onClose={() => setIsViewing(false)} />
    </>
  );
}

function FileTile({ attachment, onRetry }: TileProps) {
  const { name, uploaded, error } = attachment;
  const label = <span className="min-w-0 truncate">{name}</span>;
  if (error) {
    return (
      <button
        type="button"
        title={`${name}\n${error}`}
        aria-label={`Retry ${name}`}
        onClick={() => onRetry(attachment)}
        className={cn(FILE_TILE, "cursor-pointer shadow-[inset_0_0_0_1px_var(--destructive)]")}
      >
        <CircleAlert className="size-3.5 shrink-0 text-destructive" />
        {label}
        <RotateCw className="size-3 shrink-0 text-muted-foreground" />
      </button>
    );
  }
  return (
    <div title={name} className={FILE_TILE}>
      {uploaded ? <FileText className="size-3.5 shrink-0 text-muted-foreground" /> : <Spinner />}
      {label}
    </div>
  );
}
