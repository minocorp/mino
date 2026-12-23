import { rpc } from "@/shared/api/bridge";
import { errorMessage } from "@/shared/lib/errors";
import { showToast } from "@/shared/lib/toast";
import { addPendingAttachment, completeAttachment, removeAttachment } from "../model/attachments";

const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

async function encodeBase64(file: File): Promise<string> {
  const { promise, resolve, reject } = Promise.withResolvers<string>();
  const reader = new FileReader();
  reader.onload = () => resolve(String(reader.result));
  reader.onerror = () => reject(reader.error);
  reader.readAsDataURL(file);
  const dataUrl = await promise;
  return dataUrl.slice(dataUrl.indexOf(",") + 1);
}

async function attachFile(host: string, key: string, file: File): Promise<void> {
  if (file.size > MAX_UPLOAD_BYTES) {
    showToast({ title: `${file.name} is larger than 10 MB`, tone: "error" });
    return;
  }
  const id = crypto.randomUUID();
  const previewUrl = file.type.startsWith("image/") ? URL.createObjectURL(file) : null;
  addPendingAttachment(key, { id, name: file.name, previewUrl, uploaded: null });
  try {
    const uploaded = await rpc(host, "uploads/add", {
      name: file.name,
      media_type: file.type || "application/octet-stream",
      data: await encodeBase64(file),
    });
    completeAttachment(key, id, uploaded);
  } catch (error) {
    removeAttachment(key, id);
    showToast({ title: `Could not upload ${file.name}`, detail: errorMessage(error), tone: "error" });
  }
}

export async function attachFiles(host: string, key: string, files: Iterable<File>): Promise<void> {
  for (const file of files) await attachFile(host, key, file);
}
