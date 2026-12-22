import { useVirtualizer } from "@tanstack/react-virtual";
import { ChevronRight, ExternalLink, GitBranch, MessageSquarePlus, RotateCcw, Sparkles, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import type { FileDiff, Session } from "@mino/proto";
import { formatReviewPacket, type InlineReviewComment, sessionKey } from "@mino/state";

import { bridgeSync } from "../../client/bridge";
import { cn } from "../../lib/utils";
import { minoStore, useMino } from "../../state/useStore";
import { FileNameLabel, LineCounts } from "../../components/ui/brand";
import { Button, IconButton } from "../../components/ui/button";
import { ContextMenuPortal, useContextMenu } from "../../components/ui/context-menu";
import { MenuItem } from "../../components/ui/popover";
import { type ParsedDiffLine, type ParsedFileDiff, parseDiffsInWorker, type SplitDiffRow } from "../../worker/client";

const EMPTY_COMMENTS: InlineReviewComment[] = [];

type FlatDiffRow =
  | { id: string; kind: "file"; file: ParsedFileDiff; isOpen: boolean }
  | { id: string; kind: "unified"; file: ParsedFileDiff; line: ParsedDiffLine; isFirstHunk: boolean }
  | { id: string; kind: "split"; file: ParsedFileDiff; row: SplitDiffRow };

export function ReviewPanel({
  host,
  session,
  branch,
  onToast,
  onCrossModelReview,
}: {
  host: string;
  session: Session | null;
  branch: string | null;
  onToast: (title: string, detail?: string, tone?: "default" | "error") => void;
  onCrossModelReview: () => void;
}) {
  const diffMode = useMino((s) => s.diffMode);
  const diffTurnFilter = useMino((s) => s.diffTurnFilter);
  const diffFocusPath = useMino((s) => s.diffFocusPath);
  const externalEditor = useMino((s) => s.externalEditor);
  const sKey = session ? sessionKey(host, session.id) : "";
  const rawComments = useMino((s) => (sKey ? s.reviewComments[sKey] : undefined));
  const comments = rawComments ?? EMPTY_COMMENTS;

  const [parsedFiles, setParsedFiles] = useState<ParsedFileDiff[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [openFiles, setOpenFiles] = useState<Record<string, boolean>>({});
  const [draftComment, setDraftComment] = useState<{ file: string; line: number; side: "old" | "new" } | null>(null);
  const [draftText, setDraftText] = useState("");
  const scrollRef = useRef<HTMLDivElement>(null);

  const loadDiffs = async () => {
    if (!session) {
      setParsedFiles([]);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const raw: FileDiff[] =
        diffTurnFilter !== null
          ? await bridgeSync().rpc(host, "sessions/changes", { id: session.id, turn: diffTurnFilter })
          : await bridgeSync().rpc(host, "sessions/uncommitted", { id: session.id });
      const parsed = await parseDiffsInWorker(raw);
      setParsedFiles(parsed);
      setOpenFiles((prev) => {
        if (diffFocusPath && parsed.some((f) => f.path === diffFocusPath)) {
          return { ...prev, [diffFocusPath]: true };
        }
        const hasAnyOpen = parsed.some((f) => prev[f.path]);
        if (!hasAnyOpen && parsed.length > 0) {
          return { ...prev, [parsed[0].path]: true };
        }
        return prev;
      });
    } catch (err) {
      setError(String(err));
      setParsedFiles([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    setOpenFiles({});
  }, [diffTurnFilter, session?.id]);

  useEffect(() => {
    void loadDiffs();
  }, [host, session?.id, diffTurnFilter, session?.updated_at_ms]);

  const rows = useMemo<FlatDiffRow[]>(() => {
    const out: FlatDiffRow[] = [];
    for (const file of parsedFiles) {
      const isOpen = Boolean(openFiles[file.path]);
      out.push({ id: `f:${file.path}`, kind: "file", file, isOpen });
      if (!isOpen) continue;
      if (diffMode === "unified") {
        let seenHunk = false;
        file.unified.forEach((line, idx) => {
          const isFirstHunk = line.kind === "hunk" && !seenHunk;
          if (line.kind === "hunk") seenHunk = true;
          if (isFirstHunk) return;
          out.push({ id: `u:${file.path}:${idx}`, kind: "unified", file, line, isFirstHunk });
        });
      } else {
        let seenHunk = false;
        file.split.forEach((row, idx) => {
          const isHunk = row.left?.kind === "hunk" || row.right?.kind === "hunk";
          if (isHunk && !seenHunk) {
            seenHunk = true;
            return;
          }
          if (isHunk) seenHunk = true;
          out.push({ id: `s:${file.path}:${idx}`, kind: "split", file, row });
        });
      }
    }
    return out;
  }, [parsedFiles, openFiles, diffMode]);

  const virtualizer = useVirtualizer({
    count: rows.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: (idx) => (rows[idx]?.kind === "file" ? 36 : 20),
    overscan: 24,
  });

  useEffect(() => {
    if (!diffFocusPath) return;
    setOpenFiles((prev) => ({ ...prev, [diffFocusPath]: true }));
    const idx = rows.findIndex((r) => r.kind === "file" && r.file.path === diffFocusPath);
    if (idx >= 0) {
      virtualizer.scrollToIndex(idx, { align: "start" });
    }
  }, [diffFocusPath, rows.length]);

  const totalAdded = parsedFiles.reduce((s, f) => s + f.added, 0);
  const totalRemoved = parsedFiles.reduce((s, f) => s + f.removed, 0);

  const handleRevertFile = async (filePath: string) => {
    if (!session) return;
    try {
      await bridgeSync().rpc(host, "sessions/revert", { id: session.id, paths: [filePath] });
      onToast(`Reverted ${filePath}`);
      await loadDiffs();
    } catch (err) {
      onToast(String(err), undefined, "error");
    }
  };

  const handleSaveComment = () => {
    if (!draftComment || !draftText.trim() || !sKey) return;
    minoStore.getState().addReviewComment(sKey, {
      file: draftComment.file,
      line: draftComment.line,
      side: draftComment.side,
      text: draftText.trim(),
    });
    setDraftComment(null);
    setDraftText("");
  };

  const handleSendReview = async () => {
    if (!session || comments.length === 0) return;
    const text = formatReviewPacket(comments);
    try {
      await bridgeSync().rpc(host, "sessions/send", {
        id: session.id,
        model: session.model,
        effort: session.effort,
        delivery: "steer",
        text,
      });
      minoStore.getState().clearReviewComments(sKey);
      onToast("Sent review comments to session");
    } catch (err) {
      onToast(String(err), undefined, "error");
    }
  };

  return (
    <div data-testid="review-panel" className="flex-1 min-h-0 flex flex-col bg-background">
      {/* 34px Slim Header matching ChangesHeader.swift */}
      <div className="h-[34px] px-3 flex items-center gap-[10px] text-[12px] text-muted-foreground border-b border-border shrink-0">
        {diffTurnFilter !== null && (
          <div className="h-[22px] pl-2 pr-[2px] rounded-md bg-muted flex items-center gap-[2px] shrink-0">
            <span className="font-medium text-foreground">Turn {diffTurnFilter}</span>
            <IconButton
              label="Show all uncommitted changes"
              side={18}
              onClick={() => minoStore.getState().setDiffTurnFilter(null)}
            >
              <X size={10} />
            </IconButton>
          </div>
        )}

        {branch && (
          <div className="flex items-center gap-[6px] min-w-0">
            <GitBranch size={12} className="shrink-0" />
            <span className="truncate">{branch}</span>
          </div>
        )}

        <div className="flex-1 min-w-2" />

        {parsedFiles.length > 0 && (
          <div className="flex items-center gap-2 mino-mono shrink-0">
            <span>
              {parsedFiles.length} {parsedFiles.length === 1 ? "file" : "files"}
            </span>
            <LineCounts added={totalAdded} removed={totalRemoved} />
          </div>
        )}

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            data-testid="toggle-diff-mode"
            onClick={() => minoStore.getState().setDiffMode(diffMode === "unified" ? "split" : "unified")}
            className="h-[22px] px-2 rounded-sm border border-border text-foreground hover:bg-accent/65 cursor-pointer transition-colors"
          >
            {diffMode === "unified" ? "Split" : "Unified"}
          </button>
          <IconButton label="Review with another model" side={22} onClick={onCrossModelReview}>
            <Sparkles size={11.5} />
          </IconButton>
        </div>
      </div>

      {/* Virtualized Diff Body */}
      <div ref={scrollRef} className="flex-1 min-h-0 overflow-auto mino-scroll select-text pb-4">
        {loading && parsedFiles.length === 0 ? (
          <div className="px-4 py-3 text-[13px] text-muted-foreground">Loading changes…</div>
        ) : error ? (
          <div className="px-4 py-3 text-[13px] text-muted-foreground">{error}</div>
        ) : parsedFiles.length === 0 ? (
          <div className="px-4 py-3 text-[13px] text-muted-foreground">
            {diffTurnFilter === null ? "No uncommitted changes." : "No changes in this turn."}
          </div>
        ) : (
          <div
            style={{
              height: virtualizer.getTotalSize(),
              position: "relative",
              minWidth: "100%",
              width: diffMode === "unified" ? "max-content" : "100%",
            }}
          >
            {virtualizer.getVirtualItems().map((vItem) => {
              const item = rows[vItem.index];
              return (
                <div
                  key={item.id}
                  ref={virtualizer.measureElement}
                  data-index={vItem.index}
                  style={{
                    position: "absolute",
                    top: 0,
                    left: 0,
                    minWidth: "100%",
                    width: "100%",
                    transform: `translateY(${vItem.start}px)`,
                  }}
                >
                  {item.kind === "file" ? (
                    <DiffFileHeader
                      file={item.file}
                      isOpen={item.isOpen}
                      canRevert={diffTurnFilter === null}
                      externalEditor={externalEditor}
                      onToggle={() =>
                        setOpenFiles((prev) => ({ ...prev, [item.file.path]: !prev[item.file.path] }))
                      }
                      onRevert={() => void handleRevertFile(item.file.path)}
                    />
                  ) : item.kind === "unified" ? (
                    <DiffLineView
                      line={item.line}
                      onStartComment={(ln, side) => {
                        setDraftComment({ file: item.file.path, line: ln, side });
                        setDraftText("");
                      }}
                    />
                  ) : (
                    <div className="grid grid-cols-2 mino-mono text-[12px] leading-[20px]">
                      <div className="overflow-x-auto mino-scroll border-r border-border">
                        {item.row.left ? <DiffLineView line={item.row.left} compact /> : <div className="h-[20px]" />}
                      </div>
                      <div className="overflow-x-auto mino-scroll">
                        {item.row.right ? (
                          <DiffLineView
                            line={item.row.right}
                            compact
                            onStartComment={(ln, side) => {
                              setDraftComment({ file: item.file.path, line: ln, side });
                              setDraftText("");
                            }}
                          />
                        ) : (
                          <div className="h-[20px]" />
                        )}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Inline Comment Drawer */}
      {draftComment && (
        <div
          data-testid="inline-comment-box"
          className="p-3 space-y-2 text-[13px] bg-card border-t border-primary shrink-0"
        >
          <div className="flex items-center justify-between">
            <span className="mino-mono text-[12px] font-medium text-primary">
              {draftComment.file}:{draftComment.line}
            </span>
            <IconButton label="Cancel comment" side={20} onClick={() => setDraftComment(null)}>
              <X size={12} />
            </IconButton>
          </div>
          <input
            type="text"
            autoFocus
            value={draftText}
            onChange={(e) => setDraftText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.nativeEvent.isComposing) handleSaveComment();
              if (e.key === "Escape") setDraftComment(null);
            }}
            placeholder="Write review feedback for this line…"
            className="w-full px-2.5 py-1.5 rounded-md bg-background border border-input text-foreground outline-none text-[13px]"
          />
          <div className="flex justify-end gap-1.5">
            <Button variant="ghost" size="xs" onClick={() => setDraftComment(null)}>
              Cancel
            </Button>
            <Button variant="inverted" size="xs" data-testid="save-inline-comment" onClick={handleSaveComment}>
              Add Comment
            </Button>
          </div>
        </div>
      )}

      {/* Review Packet Footer */}
      {comments.length > 0 && (
        <div
          data-testid="review-packet-bar"
          className="p-3 space-y-2 text-[13px] bg-card border-t border-border shrink-0"
        >
          <div className="max-h-[110px] overflow-y-auto mino-scroll space-y-1">
            {comments.map((c) => (
              <div
                key={c.id}
                className="flex items-start justify-between gap-2 px-2.5 py-1.5 rounded-md bg-background border border-border"
              >
                <div className="min-w-0 text-[12px]">
                  <span className="mino-mono text-primary">
                    {c.file}:{c.line}
                  </span>{" "}
                  <span className="text-foreground">{c.text}</span>
                </div>
                <IconButton
                  label="Remove comment"
                  side={18}
                  onClick={() => minoStore.getState().removeReviewComment(sKey, c.id)}
                >
                  <X size={10} />
                </IconButton>
              </div>
            ))}
          </div>
          <div className="flex items-center justify-between">
            <span className="text-[12px] text-muted-foreground">
              <strong className="text-foreground">{comments.length}</strong> review{" "}
              {comments.length === 1 ? "comment" : "comments"}
            </span>
            <Button
              variant="inverted"
              size="compact"
              data-testid="send-review-packet"
              onClick={() => void handleSendReview()}
            >
              Send Review to Session
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

function DiffFileHeader({
  file,
  isOpen,
  canRevert,
  externalEditor,
  onToggle,
  onRevert,
}: {
  file: ParsedFileDiff;
  isOpen: boolean;
  canRevert: boolean;
  externalEditor: string;
  onToggle: () => void;
  onRevert: () => void;
}) {
  const ctx = useContextMenu();
  return (
    <>
      <div
        onContextMenu={ctx.onContextMenu}
        className="group/fh h-[36px] px-4 flex items-center gap-2 bg-background hover:bg-muted/70 transition-colors duration-100 sticky left-0"
      >
        <button
          type="button"
          onClick={onToggle}
          className="flex items-center gap-2 flex-1 min-w-0 text-left cursor-pointer text-[14px]"
        >
          <ChevronRight
            size={11}
            strokeWidth={2.2}
            className={cn("text-muted-foreground shrink-0 transition-transform duration-150", isOpen && "rotate-90")}
          />
          <FileNameLabel path={file.path} />
        </button>

        <LineCounts added={file.added} removed={file.removed} className="text-[12px]" />

        <div className="flex items-center gap-0.5 opacity-0 group-hover/fh:opacity-100 transition-opacity duration-100">
          <IconButton
            label={`Open in ${externalEditor}`}
            side={22}
            onClick={() => void bridgeSync().openInEditor(externalEditor, file.path)}
          >
            <ExternalLink size={11} />
          </IconButton>
          {canRevert && (
            <IconButton label="Revert file changes" side={22} onClick={onRevert}>
              <RotateCcw size={11} />
            </IconButton>
          )}
        </div>
      </div>

      <ContextMenuPortal pos={ctx.pos} onClose={ctx.close}>
        <MenuItem
          title="Copy Path"
          onClick={() => {
            ctx.close();
            void navigator.clipboard.writeText(file.path);
          }}
        />
        <MenuItem
          title={`Open in ${externalEditor}`}
          onClick={() => {
            ctx.close();
            void bridgeSync().openInEditor(externalEditor, file.path);
          }}
        />
        {canRevert && (
          <MenuItem
            title="Revert File"
            isDestructive
            onClick={() => {
              ctx.close();
              onRevert();
            }}
          />
        )}
      </ContextMenuPortal>
    </>
  );
}

function DiffLineView({
  line,
  compact = false,
  onStartComment,
}: {
  line: ParsedDiffLine;
  compact?: boolean;
  onStartComment?: (ln: number, side: "old" | "new") => void;
}) {
  if (line.kind === "hunk") {
    return <div className="h-[8px] my-1 bg-muted/50 w-full" />;
  }

  const lineNumber = line.kind === "del" ? line.oldLine : line.newLine;
  const isAdd = line.kind === "add";
  const isDel = line.kind === "del";

  return (
    <div
      className={cn(
        "group/dl relative min-h-[20px] flex items-start mino-mono text-[12px] leading-[20px] whitespace-pre",
        isAdd && "bg-diff-add-bg",
        isDel && "bg-diff-del-bg",
      )}
    >
      {/* 2px solid left color bar matching DiffFileSection.swift */}
      <span
        className={cn(
          "w-[2px] self-stretch shrink-0",
          isAdd ? "bg-success" : isDel ? "bg-destructive" : "bg-transparent",
        )}
      />

      {!compact && (
        <div className="relative w-[40px] pr-3 text-right text-muted-foreground shrink-0 select-none">
          <span className={cn(onStartComment && lineNumber !== null && "group-hover/dl:opacity-0")}>
            {lineNumber ?? ""}
          </span>
          {onStartComment && lineNumber !== null && (
            <button
              type="button"
              data-testid={`comment-line-${lineNumber}`}
              onClick={() => onStartComment(lineNumber, line.newLine !== null ? "new" : "old")}
              title={`Comment on line ${lineNumber}`}
              className="absolute right-2 top-[2px] w-4 h-4 rounded-sm bg-primary text-primary-foreground flex items-center justify-center opacity-0 group-hover/dl:opacity-100 transition-opacity cursor-pointer"
            >
              <MessageSquarePlus size={10} />
            </button>
          )}
        </div>
      )}

      <div className="pr-3 text-foreground">
        {line.spans.map((span, idx) => (
          <span
            key={idx}
            style={{ color: span.color }}
            className={cn(
              span.changed && isAdd && "bg-diff-add-word rounded-[2px]",
              span.changed && isDel && "bg-diff-del-word rounded-[2px]",
            )}
          >
            {span.text}
          </span>
        ))}
      </div>
    </div>
  );
}
