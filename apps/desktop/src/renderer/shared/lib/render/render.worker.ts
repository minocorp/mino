import { errorMessage } from "@/shared/lib/errors";
import { highlightCode } from "./code";
import { parseFileDiffs } from "./diff";
import { renderMarkdown } from "./markdown";
import type { WorkerRequest, WorkerResponse } from "./types";

function render(input: WorkerRequest["input"]) {
  switch (input.kind) {
    case "markdown":
      return renderMarkdown(input.text);
    case "diff":
      return parseFileDiffs(input.files);
    case "code":
      return highlightCode(input.path, input.text);
  }
}

async function answer({ id, input }: WorkerRequest): Promise<WorkerResponse> {
  try {
    return { id, output: await render(input) };
  } catch (error) {
    return { id, error: errorMessage(error) };
  }
}

self.onmessage = async (event: MessageEvent<WorkerRequest>) => self.postMessage(await answer(event.data));
