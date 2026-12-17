import { useMemo } from "react";

import type { Transcript } from "@mino/client";
import {
  MessageScroller,
  MessageScrollerButton,
  MessageScrollerContent,
  MessageScrollerItem,
  MessageScrollerViewport,
} from "@mino/ui/components/message-scroller";

import { notifyError } from "../notify-error";
import { useWorkspace, type FoundSession } from "../use-workspace";
import { composerDraft, keyOf, type SessionRef } from "../workspace";

import { outline, undoneFiles } from "./outline";
import { TurnView } from "./turn-view";
import type { TurnUndo } from "./undo";

export type ReviewTarget = {
  turn: number;
  path: string | null;
};

type ConversationProps = {
  target: SessionRef;
  found: FoundSession;
  transcript: Transcript;
  review: ReviewTarget | null;
  onReview: (review: ReviewTarget | null) => void;
};

export function Conversation({ target, found, transcript, review, onReview }: ConversationProps) {
  const workspace = useWorkspace();
  const turns = useMemo(() => outline(transcript), [transcript]);
  const { session, host } = found;
  const isWorking = session.status === "working" && !host.isOffline;
  const canUndo = !isWorking && session.status !== "question" && !host.isOffline;

  const undoFrom = (turn: number): TurnUndo => ({
    files: undoneFiles(turns, turn),
    run: (scope) => {
      workspace.hosts
        .link(target.host)
        .undo(target.id, turn, scope)
        .then((draft) => workspace.returnDraft(keyOf(target), composerDraft(draft)))
        .then(() => onReview(null))
        .catch(notifyError);
    },
  });

  const toggleReview = (turn: number, path: string | null) => {
    const isShut = path === null && review?.turn === turn;
    onReview(isShut ? null : { turn, path });
  };

  return (
    <MessageScroller>
      <MessageScrollerViewport aria-label="Conversation">
        <MessageScrollerContent className="mx-auto w-full max-w-186 gap-0 px-6 pt-5 pb-2">
          {turns.map((turn) => (
            <MessageScrollerItem key={turn.id} messageId={String(turn.id)} className="pb-10">
              <TurnView
                session={target}
                turn={turn}
                workingSinceMs={isWorking && turn === turns.at(-1) ? (session.working_since_ms ?? null) : null}
                undo={canUndo ? undoFrom(turn.id) : null}
                isReviewing={review?.turn === turn.id}
                onReview={(path) => toggleReview(turn.id, path)}
              />
            </MessageScrollerItem>
          ))}
        </MessageScrollerContent>
      </MessageScrollerViewport>
      <MessageScrollerButton />
    </MessageScroller>
  );
}
