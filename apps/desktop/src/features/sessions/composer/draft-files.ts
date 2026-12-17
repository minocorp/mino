import type { Attachment, HostLink } from "@mino/client";

import type { DraftFile } from "../workspace";

const MAX_BYTES = 10 * 1024 * 1024;
const UNKNOWN_TYPE = "application/octet-stream";

export function readFiles(files: Iterable<File>): Promise<DraftFile[]> {
  return Promise.all([...files].map(readFile));
}

export function uploadFiles(link: HostLink, files: readonly DraftFile[]): Promise<Attachment[]> {
  return Promise.all(
    files.map(({ name, mediaType, content }) =>
      content.kind === "uploaded"
        ? content.attachment
        : link.upload({ name, media_type: mediaType, data: content.data }),
    ),
  );
}

async function readFile(file: File): Promise<DraftFile> {
  if (file.size > MAX_BYTES) {
    throw new Error(`${file.name} is larger than 10 MB`);
  }
  return {
    key: crypto.randomUUID(),
    name: file.name,
    mediaType: file.type || UNKNOWN_TYPE,
    content: { kind: "picked", data: await base64Of(file) },
  };
}

function base64Of(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",")[1] ?? "");
    reader.onerror = () => reject(new Error(`failed to read ${file.name}`));
    reader.readAsDataURL(file);
  });
}
