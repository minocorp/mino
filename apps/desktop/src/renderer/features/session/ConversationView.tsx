import { defaultRangeExtractor, type Range, useVirtualizer } from "@tanstack/react-virtual";
import { ArrowDown, ChevronRight, RotateCcw } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { OutlineRow, StepGroup, TurnOutline } from "@mino/client";
import type { FileChange, Session, Step, UndoScope } from "@mino/proto";
import { sessionKey, type ViewDensity } from "@mino/state";

import { bridgeSync } from "../../client/bridge";
import {
  cn,
  describeLooked,
  describeSteps,
  formatElapsed,
  formatWorkLabel,
  stepProgressText,
  stepShownTarget,
  stepVerb,
} from "../../lib/utils";
import { minoStore, useMino } from "../../state/useStore";
import { CopyButton, FileNameLabel, InlineRichText, LineCounts } from "../../components/ui/brand";
import { Button, IconButton } from "../../components/ui/button";
import { ContextMenuPortal, useContextMenu } from "../../components/ui/context-menu";
import { BreathingDot, Spinner } from "../../components/ui/kbd";
import { MenuItem, Popover } from "../../components/ui/popover";
import { MarkdownSurface } from "./MarkdownSurface";

type FlatItem =
  | { id: string; turnId: number; isTurnEnd: boolean; kind: "row"; row: OutlineRow; replyCopyText?: string }
  | { id: string; turnId: number; isTurnEnd: boolean; kind: "changes"; changes: FileChange[] }
  | { id: string; turnId: number; isTurnEnd: boolean; kind: "live"; step: Step | null; sinceMs: number }
  | { id: string; turnId: number; isTurnEnd: boolean; kind: "waiting"; text: string }
  | { id: string; turnId: number; isTurnEnd: boolean; kind: "failed"; message: string }
  | { id: string; turnId: number; isTurnEnd: boolean; kind: "stopped" };

export function ConversationView({
  host,
  session,
  onToast,
}: {
  host: string;
  session: Session;
  onToast: (title: string, detail?: string, tone?: "default" | "error") => void;
}) {
  const key = sessionKey(host, session.id);
  const entry = useMino((s) => s.hydratedSessions[key]);
  const density = useMino((s) => s.density);
  const reviewedTurn = useMino((s) => (s.panelOpen && s.activePanelTabId === "review" ? s.diffTurnFilter : null));
  const scrollRef = useRef<HTMLDivElement>(null);
  const [atBottom, setAtBottom] = useState(true);
  const [loadingEarlier, setLoadingEarlier] = useState(false);
  const pinnedSelection = useRef<[number, number] | null>(null);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [stepDetails, setStepDetails] = useState<Record<number, string>>({});

  const turns = entry?.turns ?? [];
  const hasEarlier = entry?.hasEarlier ?? false;
  const isWorking = session.status === "working";
  const canUndo = session.status !== "working" && session.status !== "question";

  const undoFilesCount = useCallback(
    (turnId: number) => {
      const paths = new Set<string>();
      for (let i = turns.length - 1; i >= 0; i--) {
        for (const c of turns[i].changes) paths.add(c.path);
        if (turns[i].id === turnId) return paths.size;
      }
      return 0;
    },
    [turns],
  );

  const items = useMemo<FlatItem[]>(() => {
    const out: FlatItem[] = [];
    turns.forEach((turn: TurnOutline, tIdx: number) => {
      const turnStartLen = out.length;
      const isLastTurn = tIdx === turns.length - 1;
      const isOver = turn.ending !== null;

      let lastTextIndex = -1;
      const replyTexts: string[] = [];
      turn.rows.forEach((r, rIdx) => {
        if (r.kind === "text") {
          lastTextIndex = rIdx;
          replyTexts.push(r.text);
        }
      });
      const replyCopyText = isOver && replyTexts.length > 0 ? replyTexts.join("\n\n") : undefined;

      turn.rows.forEach((row, rIdx) => {
        const rid =
          row.kind === "message"
            ? `m-${row.message.id}`
            : row.kind === "text"
              ? `t-${row.id}`
              : row.kind === "steps"
                ? `s-${row.id}`
                : row.kind === "asked"
                  ? `q-${row.id}`
                  : `w-${row.id}`;
        out.push({
          id: `${turn.id}:${rid}`,
          turnId: turn.id,
          isTurnEnd: false,
          kind: "row",
          row,
          replyCopyText: rIdx === lastTextIndex ? replyCopyText : undefined,
        });
      });

      if (turn.showsStopped) {
        out.push({ id: `${turn.id}:stopped`, turnId: turn.id, isTurnEnd: false, kind: "stopped" });
      }
      if (turn.ending?.kind === "failed") {
        out.push({
          id: `${turn.id}:failed`,
          turnId: turn.id,
          isTurnEnd: false,
          kind: "failed",
          message: turn.ending.message,
        });
      }
      if (turn.changes.length > 0) {
        out.push({ id: `${turn.id}:changes`, turnId: turn.id, isTurnEnd: false, kind: "changes", changes: turn.changes });
      }
      if (isLastTurn && isWorking) {
        out.push({
          id: `${turn.id}:live`,
          turnId: turn.id,
          isTurnEnd: false,
          kind: "live",
          step: turn.running?.step ?? null,
          sinceMs: session.working_since_ms ?? turn.startedAtMs,
        });
      }
      for (const w of turn.waiting) {
        out.push({
          id: `${turn.id}:wait-${w.id}`,
          turnId: turn.id,
          isTurnEnd: false,
          kind: "waiting",
          text: w.draft.text,
        });
      }
      if (out.length > turnStartLen) {
        out[out.length - 1].isTurnEnd = true;
      }
    });
    return out;
  }, [turns, isWorking, session.working_since_ms]);

  useEffect(() => {
    const onSelectionChange = () => {
      const sel = window.getSelection();
      if (!sel || sel.isCollapsed || !scrollRef.current) {
        pinnedSelection.current = null;
        return;
      }
      const findIdx = (node: Node | null): number | null => {
        let el = node instanceof HTMLElement ? node : node?.parentElement ?? null;
        while (el && el !== scrollRef.current) {
          if (el.dataset.index !== undefined) return Number(el.dataset.index);
          el = el.parentElement;
        }
        return null;
      };
      const a = findIdx(sel.anchorNode);
      const f = findIdx(sel.focusNode);
      if (a !== null && f !== null) {
        pinnedSelection.current = [Math.min(a, f), Math.max(a, f)];
      }
    };
    document.addEventListener("selectionchange", onSelectionChange);
    return () => document.removeEventListener("selectionchange", onSelectionChange);
  }, []);

  const rangeExtractor = useCallback((range: Range) => {
    const base = defaultRangeExtractor(range);
    const pin = pinnedSelection.current;
    if (!pin) return base;
    const merged = new Set(base);
    for (let i = pin[0]; i <= pin[1]; i++) merged.add(i);
    return [...merged].sort((a, b) => a - b);
  }, []);

  const virtualizer = useVirtualizer({
    count: items.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => 96,
    overscan: 12,
    rangeExtractor,
  });

  const totalSize = virtualizer.getTotalSize();

  useEffect(() => {
    if (atBottom && items.length > 0) {
      const el = scrollRef.current;
      if (el) el.scrollTop = el.scrollHeight;
    }
  }, [items.length, totalSize, atBottom]);

  const loadEarlier = useCallback(async () => {
    if (!hasEarlier || loadingEarlier) return;
    const firstTurn = turns[0];
    if (!firstTurn) return;
    setLoadingEarlier(true);
    try {
      const history = await bridgeSync().rpc(host, "sessions/history", { id: session.id, before: firstTurn.id });
      minoStore.getState().applyHistory(host, session.id, history);
    } catch (err) {
      onToast(String(err), undefined, "error");
    } finally {
      setLoadingEarlier(false);
    }
  }, [hasEarlier, loadingEarlier, turns, host, session.id, onToast]);

  const handleScroll = () => {
    const el = scrollRef.current;
    if (!el) return;
    const gap = el.scrollHeight - el.scrollTop - el.clientHeight;
    setAtBottom(gap < 48);
    if (el.scrollTop < 400 && el.scrollHeight > 0 && hasEarlier && !loadingEarlier) {
      void loadEarlier();
    }
  };

  const scrollToBottom = () => {
    const el = scrollRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
    setAtBottom(true);
  };

  const handleUndo = async (turnId: number, scope: UndoScope) => {
    try {
      const draft = await bridgeSync().rpc(host, "sessions/undo", { id: session.id, turn: turnId, scope });
      if (draft?.text || draft?.attachments?.length) {
        minoStore.getState().giveBackDraft(key, draft);
      }
      minoStore.getState().stopReviewing();
    } catch (err) {
      onToast(String(err), undefined, "error");
    }
  };

  const toggleExpanded = (expKey: string) => {
    setExpanded((prev) => ({ ...prev, [expKey]: !prev[expKey] }));
  };

  const loadStepDetail = async (entryId: number) => {
    if (stepDetails[entryId] !== undefined) return;
    try {
      const detail = await bridgeSync().rpc(host, "sessions/step", { id: session.id, entry: entryId });
      setStepDetails((prev) => ({ ...prev, [entryId]: detail }));
    } catch (err) {
      onToast(String(err), undefined, "error");
    }
  };

  return (
    <div className="relative flex-1 min-h-0 flex flex-col">
      <div
        ref={scrollRef}
        data-testid="conversation-scroll"
        onScroll={handleScroll}
        className="flex-1 min-h-0 overflow-y-auto mino-scroll px-6 pt-5 pb-2 select-text"
        style={{ overflowAnchor: "auto" }}
      >
        <div className="max-w-[744px] mx-auto">
          {loadingEarlier && (
            <div className="flex justify-center pb-6">
              <Spinner />
            </div>
          )}

          <div
            data-testid="virtual-transcript-list"
            style={{ height: virtualizer.getTotalSize(), position: "relative", width: "100%" }}
          >
            {virtualizer.getVirtualItems().map((vItem) => {
              const item = items[vItem.index];
              return (
                <MeasuredVirtualRow
                  key={item.id}
                  index={vItem.index}
                  start={vItem.start}
                  paddingBottom={item.isTurnEnd ? 40 : 20}
                  measureElement={virtualizer.measureElement}
                >
                  <ItemView
                    item={item}
                    density={density}
                    canUndo={canUndo}
                    reviewedTurn={reviewedTurn}
                    expanded={expanded}
                    stepDetails={stepDetails}
                    undoFilesCount={undoFilesCount}
                    onToggleExpanded={toggleExpanded}
                    onLoadStepDetail={loadStepDetail}
                    onUndo={(tid, scope) => void handleUndo(tid, scope)}
                  />
                </MeasuredVirtualRow>
              );
            })}
          </div>
        </div>
      </div>

      {!atBottom && (
        <button
          type="button"
          onClick={scrollToBottom}
          title="Scroll to end"
          aria-label="Scroll to end"
          className="absolute bottom-2 left-1/2 -translate-x-1/2 w-[28px] h-[28px] rounded-full bg-popover border border-border text-foreground shadow-[0_1px_3px_rgba(0,0,0,0.2)] flex items-center justify-center cursor-pointer hover:bg-accent transition-colors"
        >
          <ArrowDown size={12} strokeWidth={2.2} />
        </button>
      )}
    </div>
  );
}

function MeasuredVirtualRow({
  index,
  start,
  paddingBottom,
  measureElement,
  children,
}: {
  index: number;
  start: number;
  paddingBottom: number;
  measureElement: (el: Element | null) => void;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    measureElement(el);
    const ro = new ResizeObserver(() => measureElement(el));
    ro.observe(el);
    return () => ro.disconnect();
  }, [measureElement, index]);

  return (
    <div
      ref={ref}
      data-index={index}
      data-testid="virtual-row"
      style={{
        position: "absolute",
        top: 0,
        left: 0,
        width: "100%",
        transform: `translateY(${start}px)`,
        paddingBottom,
      }}
    >
      {children}
    </div>
  );
}

function ItemView({
  item,
  density,
  canUndo,
  reviewedTurn,
  expanded,
  stepDetails,
  undoFilesCount,
  onToggleExpanded,
  onLoadStepDetail,
  onUndo,
}: {
  item: FlatItem;
  density: ViewDensity;
  canUndo: boolean;
  reviewedTurn: number | null;
  expanded: Record<string, boolean>;
  stepDetails: Record<number, string>;
  undoFilesCount: (turnId: number) => number;
  onToggleExpanded: (key: string) => void;
  onLoadStepDetail: (entryId: number) => void;
  onUndo: (turnId: number, scope: UndoScope) => void;
}) {
  if (item.kind === "changes") {
    return (
      <ChangesCard
        changes={item.changes}
        turnId={item.turnId}
        isReviewing={reviewedTurn === item.turnId}
      />
    );
  }

  if (item.kind === "live") {
    return <LiveRow step={item.step} sinceMs={item.sinceMs} />;
  }

  if (item.kind === "waiting") {
    return <MessageBubble text={item.text} isWaiting />;
  }

  if (item.kind === "failed") {
    return <div className="text-[14px] leading-[22.75px] text-destructive select-text">{item.message}</div>;
  }

  if (item.kind === "stopped") {
    return <div className="text-[14px] leading-[20px] text-muted-foreground">Stopped</div>;
  }

  const { row } = item;
  if (row.kind === "message") {
    return (
      <MessageBubble
        text={row.message.draft.text}
        undoFiles={row.opensTurn && canUndo ? undoFilesCount(item.turnId) : null}
        onUndo={(scope) => onUndo(item.turnId, scope)}
      />
    );
  }

  if (row.kind === "text") {
    return <ReplyMarkdown text={row.text} copyText={item.replyCopyText} />;
  }

  if (row.kind === "asked") {
    return (
      <div className="flex flex-col gap-5">
        {row.answered.map((a, i) => (
          <div key={i} className="flex flex-col gap-3">
            <div className="text-[14px] leading-[22.75px] text-foreground select-text">
              <InlineRichText text={a.question} />
            </div>
            {a.answer && <MessageBubble text={a.answer} />}
          </div>
        ))}
      </div>
    );
  }

  if (row.kind === "steps") {
    return (
      <StepSummaryView
        id={row.id}
        groups={row.groups}
        expanded={expanded}
        stepDetails={stepDetails}
        onToggleExpanded={onToggleExpanded}
        onLoadStepDetail={onLoadStepDetail}
      />
    );
  }

  const foldKey = `work-${item.turnId}-${row.id}`;
  const isOpen = density !== "summary" || Boolean(expanded[foldKey]);

  return (
    <QuietDisclosure
      isOpen={isOpen}
      onToggle={() => onToggleExpanded(foldKey)}
      label={<span className="text-muted-foreground">{formatWorkLabel(row.label)}</span>}
    >
      <div className="mt-[10px] ml-[6px] pl-[14px] py-[2px] border-l border-input flex flex-col gap-3">
        {row.blocks.map((block) =>
          block.kind === "text" ? (
            <MarkdownSurface key={block.id} text={block.text} />
          ) : (
            <StepSummaryView
              key={block.id}
              id={block.id}
              groups={block.groups}
              isListed={row.blocks.length === 1}
              expanded={expanded}
              stepDetails={stepDetails}
              onToggleExpanded={onToggleExpanded}
              onLoadStepDetail={onLoadStepDetail}
            />
          ),
        )}
      </div>
    </QuietDisclosure>
  );
}

function ReplyMarkdown({ text, copyText }: { text: string; copyText?: string }) {
  const ctx = useContextMenu();
  return (
    <>
      <div className="group/reply relative" onContextMenu={copyText ? ctx.onContextMenu : undefined}>
        <MarkdownSurface text={text} />
        {copyText && (
          <div className="pt-1 -ml-1.5 opacity-0 group-hover/reply:opacity-100 transition-opacity duration-100">
            <CopyButton text={copyText} side={26} />
          </div>
        )}
      </div>
      {copyText && (
        <ContextMenuPortal pos={ctx.pos} onClose={ctx.close}>
          <MenuItem
            title="Copy Reply"
            onClick={() => {
              ctx.close();
              void navigator.clipboard.writeText(copyText);
            }}
          />
        </ContextMenuPortal>
      )}
    </>
  );
}

function MessageBubble({
  text,
  isWaiting = false,
  undoFiles = null,
  onUndo,
}: {
  text: string;
  isWaiting?: boolean;
  undoFiles?: number | null;
  onUndo?: (scope: UndoScope) => void;
}) {
  const [undoMenuOpen, setUndoMenuOpen] = useState(false);
  const ctx = useContextMenu();

  return (
    <>
      <div className="group/bubble flex flex-col items-end pb-[6px]" onContextMenu={ctx.onContextMenu}>
        <div
          className={cn(
            "max-w-[80%] px-[14px] py-2 rounded-xl bg-muted text-foreground text-[14px] leading-[22.75px] whitespace-pre-wrap select-text",
            isWaiting && "opacity-55",
          )}
          style={{ wordBreak: "keep-all", overflowWrap: "anywhere" }}
        >
          <InlineRichText text={text} />
        </div>

        {!isWaiting && (
          <div
            className={cn(
              "pt-1 flex items-center gap-[2px] transition-opacity duration-100",
              undoMenuOpen ? "opacity-100" : "opacity-0 group-hover/bubble:opacity-100",
            )}
          >
            {undoFiles !== null && onUndo && (
              undoFiles === 0 ? (
                <IconButton label="Undo from here" side={26} onClick={() => onUndo("messages")}>
                  <RotateCcw size={12.5} />
                </IconButton>
              ) : (
                <Popover
                  open={undoMenuOpen}
                  onOpenChange={setUndoMenuOpen}
                  align="end"
                  trigger={
                    <IconButton label="Undo from here" side={26} isActive={undoMenuOpen}>
                      <RotateCcw size={12.5} />
                    </IconButton>
                  }
                >
                  <div className="w-[224px] flex flex-col gap-[1px]">
                    <MenuItem
                      title="Undo everything"
                      note={`${undoFiles} ${undoFiles === 1 ? "file" : "files"}`}
                      onClick={() => {
                        setUndoMenuOpen(false);
                        onUndo("everything");
                      }}
                    />
                    <MenuItem
                      title="Undo messages only"
                      onClick={() => {
                        setUndoMenuOpen(false);
                        onUndo("messages");
                      }}
                    />
                  </div>
                </Popover>
              )
            )}
            <CopyButton text={text} side={26} />
          </div>
        )}
      </div>

      <ContextMenuPortal pos={ctx.pos} onClose={ctx.close}>
        <MenuItem
          title="Copy Message"
          onClick={() => {
            ctx.close();
            void navigator.clipboard.writeText(text);
          }}
        />
        {undoFiles !== null && onUndo && (
          undoFiles === 0 ? (
            <MenuItem
              title="Undo from here"
              onClick={() => {
                ctx.close();
                onUndo("messages");
              }}
            />
          ) : (
            <>
              <MenuItem
                title="Undo everything"
                note={`${undoFiles} ${undoFiles === 1 ? "file" : "files"}`}
                onClick={() => {
                  ctx.close();
                  onUndo("everything");
                }}
              />
              <MenuItem
                title="Undo messages only"
                onClick={() => {
                  ctx.close();
                  onUndo("messages");
                }}
              />
            </>
          )
        )}
      </ContextMenuPortal>
    </>
  );
}

function ChangesCard({
  changes,
  turnId,
  isReviewing,
}: {
  changes: FileChange[];
  turnId: number;
  isReviewing: boolean;
}) {
  const [isListed, setIsListed] = useState(false);
  const isFolded = changes.length > 4 && !isListed;
  const shown = isFolded ? changes.slice(0, 3) : changes;
  const added = changes.reduce((sum, c) => sum + c.added, 0);
  const removed = changes.reduce((sum, c) => sum + c.removed, 0);

  return (
    <div className="rounded-lg border border-border overflow-hidden">
      <div className="h-[36px] pl-3 pr-[6px] flex items-center gap-2 text-muted-foreground">
        <span className="text-[14px]">
          {changes.length} {changes.length === 1 ? "file" : "files"} changed
        </span>
        <LineCounts added={added} removed={removed} />
        <div className="flex-1 min-w-2" />
        <Button
          variant="secondary"
          size="compact"
          onClick={() => {
            if (isReviewing) {
              minoStore.getState().stopReviewing();
            } else {
              minoStore.getState().focusDiffFile(null, turnId);
            }
          }}
        >
          Review
        </Button>
      </div>

      <div className="px-[6px] pb-[6px] flex flex-col">
        {shown.map((change) => (
          <ChangeFileRow key={change.path} change={change} turnId={turnId} />
        ))}
        {isFolded && (
          <button
            type="button"
            onClick={() => setIsListed(true)}
            className="w-full min-h-[29px] px-[6px] rounded-md text-left text-muted-foreground hover:bg-muted/60 active:bg-muted transition-colors duration-100 cursor-pointer"
          >
            {changes.length - 3} more files
          </button>
        )}
      </div>
    </div>
  );
}

function ChangeFileRow({ change, turnId }: { change: FileChange; turnId: number }) {
  const ctx = useContextMenu();
  const openReview = () => minoStore.getState().focusDiffFile(change.path, turnId);

  return (
    <>
      <button
        type="button"
        onClick={openReview}
        onContextMenu={ctx.onContextMenu}
        className="w-full min-h-[29px] px-[6px] rounded-md flex items-center gap-2 text-left hover:bg-muted/60 active:bg-muted transition-colors duration-100 cursor-pointer"
      >
        <FileNameLabel path={change.path} />
        <LineCounts added={change.added} removed={change.removed} />
      </button>

      <ContextMenuPortal pos={ctx.pos} onClose={ctx.close}>
        <MenuItem
          title="Review"
          onClick={() => {
            ctx.close();
            openReview();
          }}
        />
        <MenuItem
          title="Copy Path"
          onClick={() => {
            ctx.close();
            void navigator.clipboard.writeText(change.path);
          }}
        />
      </ContextMenuPortal>
    </>
  );
}

function QuietDisclosure({
  isOpen,
  onToggle,
  label,
  children,
}: {
  isOpen: boolean;
  onToggle: () => void;
  label: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-start w-full">
      <button
        type="button"
        onClick={onToggle}
        className="group/disc inline-flex items-center gap-2 text-left cursor-pointer max-w-full"
      >
        {label}
        <ChevronRight
          size={11}
          strokeWidth={2.2}
          className={cn(
            "text-muted-foreground shrink-0 transition-all duration-150",
            isOpen ? "rotate-90 opacity-100" : "opacity-0 group-hover/disc:opacity-100",
          )}
        />
      </button>
      {isOpen && <div className="w-full">{children}</div>}
    </div>
  );
}

function StepSummaryView({
  id,
  groups,
  isListed = false,
  expanded,
  stepDetails,
  onToggleExpanded,
  onLoadStepDetail,
}: {
  id: number;
  groups: StepGroup[];
  isListed?: boolean;
  expanded: Record<string, boolean>;
  stepDetails: Record<number, string>;
  onToggleExpanded: (key: string) => void;
  onLoadStepDetail: (entryId: number) => void;
}) {
  if (isListed || groups.length === 1) {
    return (
      <StepList
        groups={groups}
        expanded={expanded}
        stepDetails={stepDetails}
        onToggleExpanded={onToggleExpanded}
        onLoadStepDetail={onLoadStepDetail}
      />
    );
  }
  const key = `steps-${id}`;
  const flatSteps = groups.flatMap((g) => (g.kind === "single" ? [g.step.step] : g.steps.map((s) => s.step)));
  return (
    <QuietDisclosure
      isOpen={Boolean(expanded[key])}
      onToggle={() => onToggleExpanded(key)}
      label={<span className="text-muted-foreground">{describeSteps(flatSteps)}</span>}
    >
      <div className="pt-[6px] pl-4">
        <StepList
          groups={groups}
          expanded={expanded}
          stepDetails={stepDetails}
          onToggleExpanded={onToggleExpanded}
          onLoadStepDetail={onLoadStepDetail}
        />
      </div>
    </QuietDisclosure>
  );
}

function StepList({
  groups,
  expanded,
  stepDetails,
  onToggleExpanded,
  onLoadStepDetail,
}: {
  groups: StepGroup[];
  expanded: Record<string, boolean>;
  stepDetails: Record<number, string>;
  onToggleExpanded: (key: string) => void;
  onLoadStepDetail: (entryId: number) => void;
}) {
  return (
    <div className="flex flex-col gap-[6px]">
      {groups.map((g, idx) => {
        if (g.kind === "looked") {
          const key = `looked-${g.id ?? idx}`;
          return (
            <QuietDisclosure
              key={key}
              isOpen={Boolean(expanded[key])}
              onToggle={() => onToggleExpanded(key)}
              label={<span className="text-muted-foreground">{describeLooked(g.steps)}</span>}
            >
              <DetailLines
                lines={g.steps.map((s) =>
                  s.step.action === "search" ? `Searched ${s.step.target}` : s.step.target,
                )}
              />
            </QuietDisclosure>
          );
        }
        const { id, step } = g.step;
        const canExpand = step.action !== "browse" && step.action !== "use";
        if (!canExpand) {
          return <StepLabel key={id} step={step} />;
        }
        const key = `step-${id}`;
        const isOpen = Boolean(expanded[key]);
        return (
          <QuietDisclosure
            key={id}
            isOpen={isOpen}
            onToggle={() => {
              onToggleExpanded(key);
              if (!isOpen) onLoadStepDetail(id);
            }}
            label={<StepLabel step={step} />}
          >
            {stepDetails[id] !== undefined ? (
              <DetailLines lines={stepDetails[id] ? stepDetails[id].split("\n") : ["(no output)"]} />
            ) : (
              <div className="pt-2">
                <Spinner side={13} />
              </div>
            )}
          </QuietDisclosure>
        );
      })}
    </div>
  );
}

function StepLabel({ step }: { step: Step }) {
  return (
    <span className="inline-flex items-center gap-2 min-w-0 max-w-full">
      <span className="text-muted-foreground shrink-0">{stepVerb(step.action)}</span>
      <span title={step.target} className="text-foreground truncate">
        {stepShownTarget(step)}
      </span>
      <LineCounts added={step.added ?? 0} removed={step.removed ?? 0} />
      {step.status === "failed" && <span className="text-destructive shrink-0">failed</span>}
      {step.status === "stopped" && <span className="text-muted-foreground shrink-0">stopped</span>}
    </span>
  );
}

function DetailLines({ lines }: { lines: string[] }) {
  return (
    <div className="mt-2 mb-[2px] rounded-lg bg-card border border-border max-h-[320px] overflow-auto mino-scroll px-3 py-2 mino-mono text-[12px] leading-[19.5px] select-text">
      {lines.map((line, i) => {
        const first = line[0];
        const tone =
          first === "+"
            ? "text-success"
            : first === "-"
              ? "text-destructive"
              : first === "$"
                ? "text-foreground"
                : "text-muted-foreground";
        return (
          <div key={i} className={cn("whitespace-pre", tone)}>
            {line || " "}
          </div>
        );
      })}
    </div>
  );
}

function LiveRow({ step, sinceMs }: { step: Step | null; sinceMs: number }) {
  const [elapsedMs, setElapsedMs] = useState(() => Math.max(0, Date.now() - sinceMs));
  useEffect(() => {
    const t = setInterval(() => setElapsedMs(Math.max(0, Date.now() - sinceMs)), 1000);
    return () => clearInterval(t);
  }, [sinceMs]);

  return (
    <div className="flex items-center gap-2 text-[14px] leading-[20px] text-muted-foreground">
      <BreathingDot side={6} />
      <span className="truncate">{stepProgressText(step)}</span>
      <span className="mino-mono shrink-0">{formatElapsed(elapsedMs)}</span>
    </div>
  );
}
