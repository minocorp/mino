import { FileIcon, XIcon } from "lucide-react";

import { ImageThumb } from "./image-thumb";
import type { DraftFile } from "./workspace";

type AttachmentThumbProps = {
  host: string;
  file: DraftFile;
  onRemove?: () => void;
};

export function AttachmentThumb({ host, file, onRemove }: AttachmentThumbProps) {
  return (
    <div title={file.name} className="relative">
      {file.mediaType.startsWith("image/") ? (
        <ImageThumb host={host} file={file} />
      ) : (
        <div className="flex h-14 max-w-48 items-center gap-2 rounded-lg bg-muted px-3 text-sm">
          <FileIcon className="size-4 shrink-0 text-primary" />
          <span className="truncate">{file.name}</span>
        </div>
      )}
      {onRemove && (
        <button
          type="button"
          aria-label={`Remove ${file.name}`}
          onClick={onRemove}
          className="absolute -top-1.5 -right-1.5 flex size-4.5 items-center justify-center rounded-full bg-secondary text-secondary-foreground ring-1 ring-border outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring/50"
        >
          <XIcon className="size-3" />
        </button>
      )}
    </div>
  );
}
