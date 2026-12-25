import { useVirtualizer } from "@tanstack/react-virtual";
import { ChevronLeft, ExternalLink, FolderTree } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { InboxItem } from "@mino/client";
import type { FileSpot } from "@mino/state";

import { Spinner } from "@mino/ui/components/spinner";
import { canOpenInEditor, keyOf, openInEditor } from "@/entities/session";
import { CommentBox } from "@/features/review";
import { bridgeSync } from "@/shared/api/bridge";
import { editorName } from "@/shared/config/editors";
import { formatShortcut } from "@/shared/config/shortcuts";
import type { CodeSpan } from "@/shared/lib/render/types";
import { runCommand } from "@/shared/model/commands";
import { minoStore, useMino } from "@/shared/model/store";
import { CODE_LINE_HEIGHT, CodeLine } from "@/shared/ui/CodeLine";
import { CopyButton } from "@/shared/ui/CopyButton";
import { FilePath } from "@/shared/ui/FilePath";
import { IconButton } from "@/shared/ui/IconButton";
import { PanelNote } from "@/shared/ui/PanelNote";
import { useFileView } from "../model/useFileView";

export function FileViewer({
  item,
  spot,
  version,
  isActive,
}: {
  item: InboxItem;
  spot: FileSpot;
  version: string;
  isActive: boolean;
}) {
  const view = useFileView(item, spot.path, { version, isActive });

  return (
    <div data-testid="file-viewer" className="flex min-h-0 flex-1 flex-col">
      <ViewerToolbar item={item} path={spot.path} />
      {view.kind === "loading" && <PanelNote>{item.isOffline ? "This computer is offline" : <Spinner />}</PanelNote>}
      {view.kind === "note" && <PanelNote>{view.text}</PanelNote>}
      {view.kind === "image" && (
        <div className="flex min-h-0 flex-1 items-center justify-center overflow-auto p-4">
          <img src={view.source} alt={spot.path} className="max-h-full max-w-full object-contain" />
        </div>
      )}
      {view.kind === "code" && <Code item={item} spot={spot} lines={view.lines} />}
    </div>
  );
}

function ViewerToolbar({ item, path }: { item: InboxItem; path: string }) {
  const editor = useMino((s) => s.externalEditor);
  const { platform } = bridgeSync();
  return (
    <div className="flex h-9 shrink-0 items-center gap-1 border-b border-border px-2">
      <IconButton label="Back" size="icon-xs" data-testid="btn-leave-file" onClick={minoStore.getState().leaveFile}>
        <ChevronLeft />
      </IconButton>
      <FilePath path={path} className="px-1" />
      <CopyButton text={path} label="Copy Path" />
      {canOpenInEditor(item) && (
        <IconButton
          label={`Open in ${editorName(editor, platform)}`}
          size="icon-xs"
          onClick={() => void openInEditor(item, path)}
        >
          <ExternalLink />
        </IconButton>
      )}
      <IconButton
        label="All Files"
        size="icon-xs"
        keys={formatShortcut("find-file", platform)}
        onClick={() => runCommand("find-file")}
      >
        <FolderTree />
      </IconButton>
    </div>
  );
}

function Code({ item, spot, lines }: { item: InboxItem; spot: FileSpot; lines: CodeSpan[][] }) {
  const [draft, setDraft] = useState<{ line: number; text: string } | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const virtualizer = useVirtualizer({
    count: lines.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => CODE_LINE_HEIGHT,
    overscan: 24,
  });

  useEffect(() => {
    if (spot.line === null) return;
    virtualizer.scrollToIndex(Math.min(spot.line, lines.length) - 1, { align: "center" });
  }, [spot]);

  const saveComment = (text: string) => {
    if (draft) {
      const comment = { file: spot.path, line: draft.line, side: "new", text } as const;
      minoStore.getState().addReviewComment(keyOf(item), comment);
    }
    setDraft(null);
  };

  return (
    <div ref={scrollRef} className="min-h-0 flex-1 overflow-auto select-text [container-type:inline-size]">
      <div className="relative w-max min-w-full" style={{ height: virtualizer.getTotalSize() }}>
        {virtualizer.getVirtualItems().map(({ index, key, start }) => {
          const line = index + 1;
          return (
            <div
              key={key}
              ref={virtualizer.measureElement}
              data-index={index}
              className="absolute top-0 left-0 w-full"
              style={{ transform: `translateY(${start}px)` }}
            >
              <CodeLine
                number={line}
                spans={lines[index]}
                className={line === spot.line ? "bg-state-selected" : undefined}
                onComment={() => setDraft({ line, text: "" })}
              />
              {draft?.line === line && (
                <CommentBox
                  line={line}
                  text={draft.text}
                  onChange={(text) => setDraft({ line, text })}
                  onSave={saveComment}
                  onCancel={() => setDraft(null)}
                />
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
