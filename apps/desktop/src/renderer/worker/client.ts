import type { ParsedFileDiff, RenderedMdBlock } from "./render.worker";

export type { DiffSpan, ParsedDiffLine, ParsedFileDiff, RenderedMdBlock, SplitDiffRow } from "./render.worker";

let worker: Worker | null = null;
let nextReqId = 1;
const pending = new Map<number, (data: unknown) => void>();

function getWorker(): Worker {
  if (!worker) {
    worker = new Worker(new URL("./render.worker.ts", import.meta.url), { type: "module" });
    worker.onmessage = (event: MessageEvent<{ id: number; blocks?: RenderedMdBlock[]; files?: ParsedFileDiff[] }>) => {
      const resolve = pending.get(event.data.id);
      if (resolve) {
        pending.delete(event.data.id);
        resolve(event.data.blocks ?? event.data.files ?? []);
      }
    };
  }
  return worker;
}

export function renderMarkdownInWorker(text: string): Promise<RenderedMdBlock[]> {
  const id = nextReqId++;
  return new Promise((resolve) => {
    pending.set(id, (data) => resolve(data as RenderedMdBlock[]));
    getWorker().postMessage({ id, type: "markdown", text });
  });
}

export function parseDiffsInWorker(
  files: Array<{ path: string; added: number; removed: number; diff: string }>,
): Promise<ParsedFileDiff[]> {
  const id = nextReqId++;
  return new Promise((resolve) => {
    pending.set(id, (data) => resolve(data as ParsedFileDiff[]));
    getWorker().postMessage({ id, type: "diff", files });
  });
}
