import { errorMessage } from "@/shared/lib/errors";
import { parseFileDiffs } from "./diff";
import { renderMarkdown } from "./markdown";
import type { WorkerRequest, WorkerResponse } from "./types";

async function answer({ id, input }: WorkerRequest): Promise<WorkerResponse> {
  try {
    return { id, output: await (input.kind === "markdown" ? renderMarkdown(input.text) : parseFileDiffs(input.files)) };
  } catch (error) {
    return { id, error: errorMessage(error) };
  }
}

self.onmessage = async (event: MessageEvent<WorkerRequest>) => self.postMessage(await answer(event.data));
