import { FileText } from "lucide-react";
import { useState } from "react";
import type { Attachment } from "@mino/proto";

import { isShownImage, useUploadedImage } from "@/shared/api/uploadedImage";
import { ImageViewer } from "@/shared/ui/ImageViewer";

export function MessageAttachments({ host, attachments }: { host: string; attachments: Attachment[] }) {
  if (attachments.length === 0) return null;
  return (
    <div className="mb-1.5 flex flex-wrap justify-end gap-1.5">
      {attachments.map((attachment) =>
        isShownImage(attachment.media_type) ? (
          <ImageAttachment key={attachment.id} host={host} attachment={attachment} />
        ) : (
          <FileAttachment key={attachment.id} name={attachment.name} />
        ),
      )}
    </div>
  );
}

function ImageAttachment({ host, attachment }: { host: string; attachment: Attachment }) {
  const image = useUploadedImage(host, attachment);
  const [isViewing, setIsViewing] = useState(false);
  const source = image.state === "ready" ? image.url : null;

  if (image.state === "failed") return <FileAttachment name={attachment.name} />;
  return (
    <>
      <button
        type="button"
        title={attachment.name}
        aria-label={`View ${attachment.name}`}
        disabled={!source}
        onClick={() => setIsViewing(true)}
        className="h-36 min-w-24 cursor-pointer overflow-hidden rounded-lg bg-secondary"
      >
        {source && <img src={source} alt="" className="h-full max-w-80 object-cover" />}
      </button>
      <ImageViewer source={isViewing ? source : null} name={attachment.name} onClose={() => setIsViewing(false)} />
    </>
  );
}

function FileAttachment({ name }: { name: string }) {
  return (
    <div title={name} className="flex h-7 max-w-60 items-center gap-1.5 rounded-md bg-secondary px-2 text-xs">
      <FileText className="size-3.5 shrink-0 text-muted-foreground" />
      <span className="truncate">{name}</span>
    </div>
  );
}
