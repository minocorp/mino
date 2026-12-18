import type { Hosts } from "@mino/client";

import { coverOf } from "./cover";
import { Lru } from "./lru";
import type { DraftFile } from "./workspace";

const THUMBNAIL_PX = 112;
const KEPT_THUMBNAILS = 120;

export class Thumbnails {
  readonly #hosts: Hosts;
  readonly #made = new Lru<string, Promise<string>>(KEPT_THUMBNAILS, (made) => {
    made.then(URL.revokeObjectURL, () => undefined);
  });

  constructor(hosts: Hosts) {
    this.#hosts = hosts;
  }

  of({ key, mediaType, content }: DraftFile): Promise<string> {
    const id = content.kind === "uploaded" ? `${content.host}/${content.attachment.id}` : key;
    const known = this.#made.get(id);
    if (known) {
      return known;
    }
    const source =
      content.kind === "picked"
        ? Promise.resolve<Blob>(content.file)
        : this.#hosts
            .link(content.host)
            .readUpload(content.attachment.id)
            .then((data) => blobOf(data, mediaType));
    const made = source.then(thumbnailOf);
    made.catch(() => this.#made.delete(id));
    this.#made.set(id, made);
    return made;
  }
}

export function blobOf(base64: string, mediaType: string): Blob {
  const text = atob(base64);
  const bytes = new Uint8Array(text.length);
  for (let index = 0; index < text.length; index += 1) {
    bytes[index] = text.charCodeAt(index);
  }
  return new Blob([bytes], { type: mediaType });
}

async function thumbnailOf(image: Blob): Promise<string> {
  const bitmap = await createImageBitmap(image);
  const { x, y, size } = coverOf(bitmap.width, bitmap.height);
  const canvas = document.createElement("canvas");
  canvas.width = THUMBNAIL_PX;
  canvas.height = THUMBNAIL_PX;
  canvas.getContext("2d")?.drawImage(bitmap, x, y, size, size, 0, 0, THUMBNAIL_PX, THUMBNAIL_PX);
  bitmap.close();
  const thumbnail = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
  if (!thumbnail) {
    throw new Error("failed to make a thumbnail");
  }
  return URL.createObjectURL(thumbnail);
}
