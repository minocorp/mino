import { ActionMenu, copyAction } from "@mino/ui/components/action-menu";
import { Markdown } from "@mino/ui/components/markdown";

import type { SessionRef } from "../workspace";

import { ChangesCard } from "./changes-card";
import { CopyButton } from "./copy-button";
import { HoverActions } from "./hover-actions";
import { LiveRow } from "./live-row";
import { MyMessage } from "./my-message";
import type { OutlinedTurn, Piece } from "./outline";
import { StepSummary } from "./step-summary";
import type { TurnUndo } from "./undo";
import { WorkFold } from "./work-fold";

type TurnViewProps = {
  session: SessionRef;
  turn: OutlinedTurn;
  workingSinceMs: number | null;
  undo: TurnUndo | null;
  isReviewing: boolean;
  onReview: (path: string | null) => void;
};

export function TurnView({ session, turn, workingSinceMs, undo, isReviewing, onReview }: TurnViewProps) {
  const start = turn.pieces.findLastIndex(isMine) + 1;
  const earlier = turn.pieces.slice(0, start);
  const reply = turn.pieces.slice(start);
  const answer = turn.isOver && turn.answer;

  return (
    <div className="flex flex-col gap-5">
      {earlier.map((piece) => renderPiece(piece, session, undo))}
      <ActionMenu
        groups={answer ? [[copyAction("Copy reply", answer)]] : []}
        className="group/message relative flex flex-col gap-5 empty:hidden"
      >
        {reply.map((piece) => renderPiece(piece, session, undo))}
        {turn.failure && <p className="text-sm text-destructive select-text">{turn.failure}</p>}
        {turn.changes.length > 0 && (
          <ChangesCard changes={turn.changes} isReviewing={isReviewing} onReview={onReview} />
        )}
        {answer && (
          <HoverActions align="start">
            <CopyButton text={answer} />
          </HoverActions>
        )}
      </ActionMenu>
      {workingSinceMs !== null && <LiveRow step={turn.running} sinceMs={workingSinceMs} />}
      {turn.waiting.map((entry) => (
        <MyMessage key={entry.id} host={session.host} text={entry.text} attachments={entry.attachments} isWaiting />
      ))}
    </div>
  );
}

function isMine({ kind }: Piece): boolean {
  return kind === "message" || kind === "answer";
}

function renderPiece(piece: Piece, session: SessionRef, undo: TurnUndo | null) {
  const key = `${piece.kind}-${piece.id}`;
  switch (piece.kind) {
    case "message":
      return (
        <MyMessage
          key={key}
          host={session.host}
          text={piece.entry.text}
          attachments={piece.entry.attachments}
          undo={piece.opensTurn ? undo : null}
        />
      );
    case "answer":
      return <MyMessage key={key} host={session.host} text={piece.text} />;
    case "text":
      return (
        <Markdown key={key} className="select-text">
          {piece.text}
        </Markdown>
      );
    case "steps":
      return <StepSummary key={key} session={session} steps={piece.steps} />;
    case "work":
      return <WorkFold key={key} session={session} label={piece.label} blocks={piece.blocks} />;
    case "stopped":
      return (
        <p key={key} className="text-sm text-muted-foreground">
          Stopped
        </p>
      );
  }
}
