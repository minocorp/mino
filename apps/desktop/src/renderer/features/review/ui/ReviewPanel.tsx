import { useVirtualizer } from "@tanstack/react-virtual";
import { useEffect, useMemo, useRef, useState } from "react";
import type { InboxItem } from "@mino/client";

import { Spinner } from "@mino/ui/components/spinner";
import { keyOf } from "@/entities/session";
import { rpc } from "@/shared/api/bridge";
import type { ParsedFileDiff } from "@/shared/lib/render/types";
import { showError } from "@/shared/lib/toast";
import { minoStore, useMino } from "@/shared/model/store";
import { CODE_LINE_HEIGHT } from "@/shared/ui/CodeLine";
import { ConfirmDialog } from "@/shared/ui/ConfirmDialog";
import { PanelNote } from "@/shared/ui/PanelNote";
import { buildDiffRows, type CommentAnchor, type DiffRow } from "../model/diffRows";
import { useDiffs } from "../model/useDiffs";
import { CommentBox } from "./CommentBox";
import { DiffFileHeader, FILE_HEADER_HEIGHT } from "./DiffFileHeader";
import { DiffLine, DiffLinePair } from "./DiffLine";
import { ReviewPacket } from "./ReviewPacket";
import { ReviewToolbar } from "./ReviewToolbar";

const NO_FILES: ParsedFileDiff[] = [];

export function ReviewPanel({ item }: { item: InboxItem }) {
  const turn = useMino((s) => s.diffTurnFilter);
  return <Review key={`${keyOf(item)}:${turn}`} item={item} turn={turn} />;
}

function Review({ item, turn }: { item: InboxItem; turn: number | null }) {
  const { diffs, reload } = useDiffs(item.host, item.session, turn);
  const files = diffs.kind === "loaded" ? diffs.files : NO_FILES;
  const canRevert = turn === null && !item.isOffline && item.session.status !== "working";
  const [revertPath, setRevertPath] = useState<string | null>(null);
  const shownPath = useRef<string | null>(null);
  if (revertPath) shownPath.current = revertPath;

  const confirmRevert = () => {
    if (!revertPath) return;
    const target = revertPath;
    setRevertPath(null);
    void rpc(item.host, "sessions/revert", { id: item.session.id, paths: [target] })
      .then(reload)
      .catch(showError);
  };

  return (
    <div data-testid="review-panel" className="flex min-h-0 flex-1 flex-col bg-background">
      <ReviewToolbar item={item} files={files} turn={turn} />
      {files.length > 0 && <DiffList item={item} files={files} onRevert={canRevert ? setRevertPath : undefined} />}
      {diffs.kind === "loading" && (
        <PanelNote>
          <Spinner />
        </PanelNote>
      )}
      {diffs.kind === "failed" && <PanelNote>{diffs.message}</PanelNote>}
      {diffs.kind === "loaded" && files.length === 0 && (
        <PanelNote>{turn === null ? "No uncommitted changes" : "No changes in this turn"}</PanelNote>
      )}
      <ReviewPacket item={item} />
      <ConfirmDialog
        open={revertPath !== null}
        title="Revert File?"
        message={
          shownPath.current
            ? `Discard uncommitted changes to ${shownPath.current}? This cannot be undone.`
            : "Discard uncommitted changes to this file? This cannot be undone."
        }
        confirmLabel="Revert"
        onConfirm={confirmRevert}
        onCancel={() => setRevertPath(null)}
      />
    </div>
  );
}

function DiffList({
  item,
  files,
  onRevert,
}: {
  item: InboxItem;
  files: ParsedFileDiff[];
  onRevert?: (path: string) => void;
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
    estimateSize: (index) => (rows[index].kind === "file" ? FILE_HEADER_HEIGHT : CODE_LINE_HEIGHT),
    overscan: 24,
  });

  useEffect(() => {
    if (!focusPath) return;
    setToggled((current) => ({ ...current, [focusPath]: true }));
    const index = rows.findIndex((row) => row.kind === "file" && row.file.path === focusPath);
    if (index >= 0) virtualizer.scrollToIndex(index, { align: "start" });
  }, [focusPath]);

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
            onRevert={onRevert ? () => onRevert(row.file.path) : undefined}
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
            line={row.anchor.line}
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
