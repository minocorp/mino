import type { FileDiff } from "@mino/proto";

import type { CodeSpan, ParsedFileDiff, RenderedMdBlock, WorkerRequest, WorkerResponse } from "./types";

interface Waiter {
  resolve: (output: never) => void;
  reject: (error: Error) => void;
}

let worker: Worker | null = null;
let nextId = 1;
const waiting = new Map<number, Waiter>();

function getWorker(): Worker {
  if (worker) return worker;
  worker = new Worker(new URL("./render.worker.ts", import.meta.url), { type: "module" });
  worker.onmessage = ({ data }: MessageEvent<WorkerResponse>) => {
    const waiter = waiting.get(data.id);
    waiting.delete(data.id);
    if ("error" in data) waiter?.reject(new Error(data.error));
    else waiter?.resolve(data.output as never);
  };
  worker.onerror = ({ message }) => {
    for (const { reject } of waiting.values()) reject(new Error(message || "The renderer stopped"));
    waiting.clear();
    worker?.terminate();
    worker = null;
  };
  return worker;
}

function request<Output>(input: WorkerRequest["input"]): Promise<Output> {
  const id = nextId++;
  return new Promise<Output>((resolve, reject) => {
    waiting.set(id, { resolve, reject });
    getWorker().postMessage({ id, input } satisfies WorkerRequest);
  });
}

export function renderMarkdownInWorker(text: string): Promise<RenderedMdBlock[]> {
  return request({ kind: "markdown", text });
}

export function parseDiffsInWorker(files: FileDiff[]): Promise<ParsedFileDiff[]> {
  return request({ kind: "diff", files });
}

export function highlightInWorker(path: string, text: string): Promise<CodeSpan[][]> {
  return request({ kind: "code", path, text });
}
