import { useEffect, useState } from "react";
import { XIcon } from "lucide-react";

import type { FileDiff } from "@mino/client";

import type { ReviewTarget } from "../conversation/conversation";
import { countOf, messageOf } from "../format";
import { IconButton } from "../icon-button";
import { useWorkspace } from "../use-workspace";
import type { SessionRef } from "../workspace";

import { ReviewFile } from "./review-file";

type ReviewPanelProps = {
  target: SessionRef;
  review: ReviewTarget;
  onClose: () => void;
};

export function ReviewPanel({ target: { host, id }, review, onClose }: ReviewPanelProps) {
  const { hosts } = useWorkspace();
  const [files, setFiles] = useState<readonly FileDiff[]>([]);
  const [failure, setFailure] = useState<string | null>(null);
  const { turn } = review;

  useEffect(() => {
    let isCurrent = true;
    hosts
      .link(host)
      .changes(id, turn)
      .then((loaded) => isCurrent && setFiles(loaded))
      .catch((error: unknown) => isCurrent && setFailure(messageOf(error)));
    return () => {
      isCurrent = false;
    };
  }, [hosts, host, id, turn]);

  return (
    <aside aria-label="Review" className="flex w-127 max-w-1/2 shrink-0 animate-in flex-col border-l duration-200 fade-in-0 slide-in-from-right-4">
      <header data-tauri-drag-region className="flex h-12 shrink-0 items-center justify-between pr-2.5 pl-4 text-sm">
        <h2 className="pointer-events-none text-muted-foreground">
          {files.length > 0 && `${countOf(files.length, "file")} changed`}
        </h2>
        <IconButton label="Close review" onClick={onClose}>
          <XIcon />
        </IconButton>
      </header>
      <div className="scrollbar-thin min-h-0 flex-1 overflow-y-auto pb-4">
        {failure && <p className="px-4 text-sm text-destructive">{failure}</p>}
        {files.map((file, index) => (
          <ReviewFile key={file.path} file={file} review={review} isFirst={index === 0} />
        ))}
      </div>
    </aside>
  );
}
