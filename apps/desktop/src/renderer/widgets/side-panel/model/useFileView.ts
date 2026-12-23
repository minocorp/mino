import { useEffect, useState } from "react";
import type { InboxItem } from "@mino/client";
import type { UnavailableReason } from "@mino/proto";

import { rpc } from "@/shared/api/bridge";
import { highlightInWorker } from "@/shared/lib/render/client";
import type { CodeSpan } from "@/shared/lib/render/types";
import { describeFailure } from "../lib/failure";

export type FileView =
  | { kind: "loading" }
  | { kind: "code"; lines: CodeSpan[][] }
  | { kind: "image"; source: string }
  | { kind: "note"; text: string };

const REASONS: Record<UnavailableReason, string> = {
  missing: "This file does not exist",
  outside: "This file is outside the project",
  folder: "This is a folder",
  binary: "This file is not text",
  too_large: "This file is too large to show",
};

async function readFile(host: string, id: string, path: string): Promise<FileView> {
  try {
    const content = await rpc(host, "files/read", { root: { kind: "session", id }, path });
    switch (content.kind) {
      case "text":
        return { kind: "code", lines: await highlightInWorker(path, content.text) };
      case "image":
        return { kind: "image", source: `data:${content.media_type};base64,${content.base64}` };
      case "unavailable":
        return { kind: "note", text: REASONS[content.reason] };
    }
  } catch (error) {
    return { kind: "note", text: describeFailure(error) };
  }
}

export function useFileView(
  { host, session: { id } }: InboxItem,
  path: string,
  { version, isActive }: { version: string; isActive: boolean },
): FileView {
  const [view, setView] = useState<FileView>({ kind: "loading" });

  useEffect(() => {
    if (!isActive) return;
    let isStale = false;
    void readFile(host, id, path).then((next) => {
      if (!isStale) setView(next);
    });
    return () => {
      isStale = true;
    };
  }, [host, id, path, version, isActive]);

  return view;
}
