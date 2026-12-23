import { useVirtualizer } from "@tanstack/react-virtual";
import { type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import type { InboxItem } from "@mino/client";

import { keyOf } from "@/actions/sessions";
import { rpc } from "@/client/bridge";
import { Spinner } from "@/components/ui/status";
import { fileName } from "@/lib/path";
import { minoStore, useMino } from "@/state/store";
import { showError, showToast } from "@/state/toasts";
import type { ParsedFileDiff } from "@/worker/types";
import { CommentBox } from "./CommentBox";
import { DiffFileHeader } from "./DiffFileHeader";
import { DiffLine, DiffLinePair } from "./DiffLine";
import { buildDiffRows, type CommentAnchor, type DiffRow } from "./diffRows";
import { ReviewPacket } from "./ReviewPacket";
import { ReviewToolbar } from "./ReviewToolbar";
import { useDiffs } from "./useDiffs";

const FILE_ROW_HEIGHT = 36;
const LINE_HEIGHT = 20;
const NO_FILES: ParsedFileDiff[] = [];

export function ReviewPanel({ item }: { item: InboxItem }) {
  const turn = useMino((s) => s.diffTurnFilter);
  return <Review key={`${keyOf(item)}:${turn}`} item={item} turn={turn} />;
}

function Review({ item, turn }: { item: InboxItem; turn: number | null }) {
  const { diffs, reload } = useDiffs(item.host, item.session, turn);
  const files = diffs.kind === "loaded" ? diffs.files : NO_FILES;

  return (
    <div data-testid="review-panel" className="flex min-h-0 flex-1 flex-col bg-background">
      <ReviewToolbar item={item} files={files} turn={turn} />
      {files.length > 0 && <DiffList item={item} files={files} canRevert={turn === null} onReverted={reload} />}
      {diffs.kind === "loading" && (
        <Note>
          <Spinner />
        </Note>
      )}
      {diffs.kind === "failed" && <Note>{diffs.message}</Note>}
      {diffs.kind === "loaded" && files.length === 0 && (
        <Note>{turn === null ? "No uncommitted changes" : "No changes in this turn"}</Note>
      )}
      <ReviewPacket item={item} />
    </div>
  );
}

function Note({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-0 flex-1 items-center justify-center px-6 text-center text-muted-foreground">
      {children}
    </div>
  );
}

function DiffList({
  item,
  files,
  canRevert,
  onReverted,
}: {
  item: InboxItem;
  files: ParsedFileDiff[];
  canRevert: boolean;
  onReverted: () => void;
}) {
  const mode = useMino((s) => s.diffMode);
  const focusPath = useMino((s) => s.diffFocusPath);
  const [toggled, setToggled] = useState<Record<string, boolean>>({});
  const [draft, setDraft] = useState<CommentAnchor | null>(null);
  const [draftText, setDraftText] = useState("");
  const scrollRef = useRef<HTMLDivElement>(null);

  const initialPath = files.find((file) => file.path === focusPath)?.path ?? files[0].path;
  const rows = useMemo(
    () => buildDiffRows(files, { mode, draft, isOpen: (path) => toggled[path] ?? path === initialPath }),
    [files, mode, draft, toggled, initialPath],
  );

  const virtualizer = useVirtualizer({
    count: rows.length,
    getScrollElement: () => scrollRef.current,
    getItemKey: (index) => rows[index].id,
    estimateSize: (index) => (rows[index].kind === "file" ? FILE_ROW_HEIGHT : LINE_HEIGHT),
    overscan: 24,
  });

  useEffect(() => {
    if (!focusPath) return;
    setToggled((current) => ({ ...current, [focusPath]: true }));
    const index = rows.findIndex((row) => row.kind === "file" && row.file.path === focusPath);
    if (index >= 0) virtualizer.scrollToIndex(index, { align: "start" });
  }, [focusPath]);

  const revert = async (path: string) => {
    try {
      await rpc(item.host, "sessions/revert", { id: item.session.id, paths: [path] });
      showToast({ title: `Reverted ${fileName(path)}` });
      onReverted();
    } catch (error) {
      showError(error);
    }
  };

  const startComment = (anchor: CommentAnchor) => {
    setDraft(anchor);
    setDraftText("");
  };

  const saveComment = (text: string) => {
    if (draft) minoStore.getState().addReviewComment(keyOf(item), { ...draft, text });
    setDraft(null);
  };

  const renderRow = (row: DiffRow) => {
    switch (row.kind) {
      case "file":
        return (
          <DiffFileHeader
            item={item}
            file={row.file}
            isOpen={row.isOpen}
            onToggle={() => setToggled((current) => ({ ...current, [row.file.path]: !row.isOpen }))}
            onRevert={canRevert ? () => void revert(row.file.path) : undefined}
          />
        );
      case "gap":
        return <div className="my-1 h-2 bg-state-hover" />;
      case "unified":
        return <DiffLine file={row.file} line={row.line} onComment={startComment} />;
      case "split":
        return <DiffLinePair file={row.file} pair={row.pair} onComment={startComment} />;
      case "comment":
        return (
          <CommentBox
            anchor={row.anchor}
            text={draftText}
            onChange={setDraftText}
            onSave={saveComment}
            onCancel={() => setDraft(null)}
          />
        );
    }
  };

  return (
    <div ref={scrollRef} className="min-h-0 flex-1 overflow-auto pb-4 select-text [container-type:inline-size]">
      <div
        className="relative min-w-full"
        style={{ height: virtualizer.getTotalSize(), width: mode === "unified" ? "max-content" : undefined }}
      >
        {virtualizer.getVirtualItems().map(({ index, key, start }) => (
          <div
            key={key}
            ref={virtualizer.measureElement}
            data-index={index}
            className="absolute top-0 left-0 w-full"
            style={{ transform: `translateY(${start}px)` }}
          >
            {renderRow(rows[index])}
          </div>
        ))}
      </div>
    </div>
  );
}
