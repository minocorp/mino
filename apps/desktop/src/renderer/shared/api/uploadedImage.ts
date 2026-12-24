import { useEffect, useState } from "react";
import type { Attachment } from "@mino/proto";

import { rpc } from "./bridge";

const SHOWN_IMAGES = new Set(["image/png", "image/jpeg", "image/gif", "image/webp"]);
const MAX_KEPT = 40;
const loaded = new Map<string, Promise<string>>();

type Upload = Pick<Attachment, "id" | "media_type">;

export type UploadedImage = { state: "loading" } | { state: "ready"; url: string } | { state: "failed" };

export function isShownImage(mediaType: string): boolean {
  return SHOWN_IMAGES.has(mediaType);
}

function loadImage(host: string, { id, media_type }: Upload): Promise<string> {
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

export function useUploadedImage(host: string, attachment: Upload | null): UploadedImage {
  const [image, setImage] = useState<UploadedImage>({ state: "loading" });
  const id = attachment?.id;

  useEffect(() => {
    if (!attachment) return;
    let isStale = false;
    setImage({ state: "loading" });
    loadImage(host, attachment)
      .then((url) => !isStale && setImage({ state: "ready", url }))
      .catch(() => !isStale && setImage({ state: "failed" }));
    return () => {
      isStale = true;
    };
  }, [host, id]);

  return image;
}
