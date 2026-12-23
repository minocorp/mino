import path from "node:path";
import { nativeImage, net } from "electron";

import { imageNameOf } from "./image-name";
import { isWebLink } from "./web-link";

const MAX_IMAGE_SIDE = 2576;
const JPEG_QUALITY = 85;
const MAX_DOWNLOAD_BYTES = 10 * 1024 * 1024;
const DOWNLOAD_TIMEOUT_MS = 20_000;
const EXTENSIONS = new Map([
  ["image/png", "png"],
  ["image/jpeg", "jpg"],
  ["image/gif", "gif"],
  ["image/webp", "webp"],
]);

export interface DownloadedImage {
  name: string;
  type: string;
  bytes: Uint8Array<ArrayBuffer>;
}

export async function imageAsJpeg(file: string): Promise<Uint8Array<ArrayBuffer> | null> {
  if (process.platform === "linux" || !path.isAbsolute(file)) return null;
  const image = await nativeImage.createThumbnailFromPath(file, { width: MAX_IMAGE_SIDE, height: MAX_IMAGE_SIDE });
  return image.isEmpty() ? null : new Uint8Array(image.toJPEG(JPEG_QUALITY));
}

async function readLimited(response: Response): Promise<Uint8Array<ArrayBuffer>> {
  const chunks: Uint8Array[] = [];
  const reader = response.body?.getReader();
  let size = 0;
  for (let part = await reader?.read(); part?.value; part = await reader?.read()) {
    size += part.value.byteLength;
    if (size > MAX_DOWNLOAD_BYTES) {
      await reader?.cancel();
      throw new Error("It is larger than 10 MB.");
    }
    chunks.push(part.value);
  }
  return new Uint8Array(Buffer.concat(chunks));
}

export async function downloadImage(url: string): Promise<DownloadedImage> {
  const isInline = url.startsWith("data:image/");
  if (!isInline && !isWebLink(url)) throw new Error("Its address is not a web address.");
  const signal = AbortSignal.timeout(DOWNLOAD_TIMEOUT_MS);
  const response = isInline ? await fetch(url) : await net.fetch(url, { credentials: "omit", signal });
  if (!response.ok) throw new Error(`The website answered with ${response.status}.`);
  const [type = ""] = (response.headers.get("content-type") ?? "").split(";");
  const extension = EXTENSIONS.get(type);
  if (!extension) throw new Error("Only PNG, JPEG, GIF, and WebP images can be attached this way.");
  return { name: imageNameOf(url, extension), type, bytes: await readLimited(response) };
}
