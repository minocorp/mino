import { bridgeSync, rpc } from "@/shared/api/bridge";
import { isShownImage } from "@/shared/api/uploadedImage";
import { errorMessage } from "@/shared/lib/errors";
import { showToast } from "@/shared/lib/toast";
import { addPendingAttachments, changeAttachment, getAttachments, type PendingAttachment } from "../model/attachments";

const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;
const NEEDS_JPEG = /\.(heic|heif|tiff?)$/i;

async function encodeBase64(file: File): Promise<string> {
  const { promise, resolve, reject } = Promise.withResolvers<string>();
  const reader = new FileReader();
  reader.onload = () => resolve(String(reader.result));
  reader.onerror = () => reject(reader.error);
  reader.readAsDataURL(file);
  const dataUrl = await promise;
  return dataUrl.slice(dataUrl.indexOf(",") + 1);
}

async function asReadableImage(file: File): Promise<File> {
  if (!NEEDS_JPEG.test(file.name)) return file;
  const jpeg = await bridgeSync()
    .imageAsJpeg(file)
    .catch(() => null);
  return jpeg ? new File([jpeg], file.name.replace(NEEDS_JPEG, ".jpg"), { type: "image/jpeg" }) : file;
}

function previewOf(file: File): string | null {
  return isShownImage(file.type) ? URL.createObjectURL(file) : null;
}

async function upload(host: string, key: string, id: string, original: File): Promise<void> {
  try {
    const file = await asReadableImage(original);
    if (!getAttachments(key).some((attachment) => attachment.id === id)) return;
    if (file !== original) changeAttachment(key, id, { name: file.name, file, previewUrl: previewOf(file) });
    const uploaded = await rpc(host, "uploads/add", {
      name: file.name,
      media_type: file.type || "application/octet-stream",
      data: await encodeBase64(file),
    });
    changeAttachment(key, id, { uploaded, uploadedAtMs: Date.now() });
  } catch (error) {
    changeAttachment(key, id, { error: errorMessage(error) });
  }
}

export async function attachFiles(host: string, key: string, files: File[]): Promise<void> {
  const tooLarge = files.filter((file) => file.size > MAX_UPLOAD_BYTES);
  if (tooLarge.length > 0) {
    const names = tooLarge.map(({ name }) => name).join(", ");
    showToast({ title: "Files must be 10 MB or smaller", detail: `Not attached: ${names}`, tone: "error" });
  }
  const accepted = files
    .filter((file) => file.size <= MAX_UPLOAD_BYTES)
    .map((file) => ({ id: crypto.randomUUID(), name: file.name, previewUrl: previewOf(file), uploaded: null, file }));
  addPendingAttachments(key, accepted);
  await Promise.all(accepted.map(({ id, file }) => upload(host, key, id, file)));
}

export async function attachImageFromWeb(host: string, key: string, url: string): Promise<void> {
  try {
    const { name, type, bytes } = await bridgeSync().downloadImage(url);
    await attachFiles(host, key, [new File([bytes], name, { type })]);
  } catch (error) {
    showToast({ title: "Couldn’t get that image", detail: errorMessage(error), tone: "error" });
  }
}

export async function retryAttachment(host: string, key: string, { id, file }: PendingAttachment): Promise<void> {
  if (!file) return;
  changeAttachment(key, id, { error: undefined });
  await upload(host, key, id, file);
}
