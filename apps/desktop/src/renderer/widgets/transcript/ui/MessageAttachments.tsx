import { FileText } from "lucide-react";
import { useEffect, useState } from "react";
import type { Attachment } from "@mino/proto";

import { rpc } from "@/shared/api/bridge";

const SHOWN_IMAGES = new Set(["image/png", "image/jpeg", "image/gif", "image/webp"]);
const MAX_KEPT = 40;
const loaded = new Map<string, Promise<string>>();

function loadImage(host: string, { id, media_type }: Attachment): Promise<string> {
  const key = `${host}:${id}`;
  const known = loaded.get(key);
  if (known) return known;
  const image = rpc(host, "uploads/read", { id }).then((data) => `data:${media_type};base64,${data}`);
  image.catch(() => loaded.delete(key));
  loaded.set(key, image);
  const [oldest] = loaded.keys();
  if (loaded.size > MAX_KEPT && oldest) loaded.delete(oldest);
  return image;
}

export function MessageAttachments({ host, attachments }: { host: string; attachments: Attachment[] }) {
  if (attachments.length === 0) return null;
  return (
    <div className="mb-1.5 flex flex-wrap justify-end gap-1.5">
      {attachments.map((attachment) =>
        SHOWN_IMAGES.has(attachment.media_type) ? (
          <ImageAttachment key={attachment.id} host={host} attachment={attachment} />
        ) : (
          <FileAttachment key={attachment.id} name={attachment.name} />
        ),
      )}
    </div>
  );
}

function ImageAttachment({ host, attachment }: { host: string; attachment: Attachment }) {
  const [source, setSource] = useState<string | null>(null);
  const [hasFailed, setHasFailed] = useState(false);

  useEffect(() => {
    let isStale = false;
    loadImage(host, attachment)
      .then((url) => !isStale && setSource(url))
      .catch(() => !isStale && setHasFailed(true));
    return () => {
      isStale = true;
    };
  }, [host, attachment.id]);

  if (hasFailed) return <FileAttachment name={attachment.name} />;
  return (
    <div title={attachment.name} className="h-36 min-w-24 overflow-hidden rounded-lg bg-secondary">
      {source && <img src={source} alt={attachment.name} className="h-full max-w-80 object-cover" />}
    </div>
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
