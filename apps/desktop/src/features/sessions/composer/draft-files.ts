import type { DraftFile } from "../workspace";

const MAX_BYTES = 10 * 1024 * 1024;
const UNKNOWN_TYPE = "application/octet-stream";

export function pickedFile(file: File): DraftFile {
  if (file.size > MAX_BYTES) {
    throw new Error(`${file.name} is larger than 10 MB`);
  }
  return {
    key: crypto.randomUUID(),
    name: file.name,
    mediaType: file.type || UNKNOWN_TYPE,
    content: { kind: "picked", file },
  };
}

export function base64Of(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",")[1] ?? "");
    reader.onerror = () => reject(new Error(`failed to read ${file.name}`));
    reader.readAsDataURL(file);
  });
}
