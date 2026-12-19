import { useCallback, useMemo, useRef, useState } from "react";

import type { Transcript, UndoScope } from "@mino/client";
import {
  MessageScroller,
  MessageScrollerButton,
  MessageScrollerContent,
  MessageScrollerItem,
  MessageScrollerViewport,
} from "@mino/ui/components/message-scroller";
import { Spinner } from "@mino/ui/components/spinner";

import { notifyError } from "../notify-error";
import { useWorkspace, type FoundSession } from "../use-workspace";
import { composerDraft, keyOf, type SessionRef } from "../workspace";

import { createOutliner, undoCounts } from "./outline";
import { TurnBoundary } from "./turn-boundary";
import { TurnView } from "./turn-view";
import { useTurnWindow } from "./use-turn-window";

export type ReviewTarget = {
  turn: number;
  path: string | null;
};

type ConversationProps = {
  target: SessionRef;
  found: FoundSession;
  transcript: Transcript;
  reviewedTurn: number | null;
  onReview: (review: ReviewTarget | null) => void;
};

export function Conversation({ target, found, transcript, reviewedTurn, onReview }: ConversationProps) {
  const workspace = useWorkspace();
  const [outliner] = useState(createOutliner);
  const turns = useMemo(() => outliner(transcript), [outliner, transcript]);
  const undoFiles = useMemo(() => undoCounts(turns), [turns]);
  const content = useRef<HTMLDivElement>(null);
  const [isLoadingEarlier, setIsLoadingEarlier] = useState(false);
  const { session, host } = found;
  const isWorking = session.status === "working" && !host.isOffline;
  const canUndo = !isWorking && session.status !== "question" && !host.isOffline;

  const loadEarlier = () => {
    if (!transcript.hasEarlier || isLoadingEarlier || host.isOffline) {
      return;
    }
    setIsLoadingEarlier(true);
    workspace.hosts
      .loadEarlier(target.host, target.id)
      .catch(notifyError)
      .finally(() => setIsLoadingEarlier(false));
  };
  const { start, end, before, after } = useTurnWindow(content, turns, loadEarlier);

  const undo = useCallback(
    (turn: number, scope: UndoScope) => {
      workspace.hosts
        .link(target.host)
        .undo(target.id, turn, scope)
        .then((draft) => workspace.returnDraft(keyOf(target), composerDraft(target.host, draft)))
        .then(() => onReview(null))
        .catch(notifyError);
    },
    [workspace, target, onReview],
  );

  return (
    <MessageScroller>
      <MessageScrollerViewport aria-label="Conversation">
        <MessageScrollerContent ref={content} className="mx-auto w-full max-w-186 gap-0 px-6 pt-5 pb-2">
          {isLoadingEarlier && start === 0 && (
            <div className="flex justify-center pb-6 text-muted-foreground">
              <Spinner />
            </div>
          )}
          {before > 0 && <div aria-hidden style={{ height: before }} />}
          {turns.slice(start, end).map((turn) => (
            <MessageScrollerItem key={turn.id} messageId={String(turn.id)} className="pb-10">
              <TurnBoundary turn={turn}>
                <TurnView
                  session={target}
                  turn={turn}
                  workingSinceMs={isWorking && turn === turns.at(-1) ? (session.working_since_ms ?? null) : null}
                  undoFiles={canUndo ? (undoFiles.get(turn.id) ?? 0) : null}
                  onUndo={undo}
                  isReviewing={reviewedTurn === turn.id}
                  onReview={onReview}
                />
              </TurnBoundary>
            </MessageScrollerItem>
          ))}
          {after > 0 && <div aria-hidden style={{ height: after }} />}
        </MessageScrollerContent>
      </MessageScrollerViewport>
      <MessageScrollerButton />
    </MessageScroller>
  );
}
