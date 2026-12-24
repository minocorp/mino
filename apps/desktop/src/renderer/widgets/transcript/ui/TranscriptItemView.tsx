import { Archive, CircleAlert, SquareTerminal } from "lucide-react";
import type { AnsweredQuestion, OutlineRow, TurnOutline } from "@mino/client";
import type { Draft, EndedTask } from "@mino/proto";

import { Button } from "@mino/ui/components/button";
import { RichText, toggleArchived } from "@/entities/session";
import { askToUndoEverything, undoTurn } from "@/features/undo-turn";
import { useTranscript } from "../model/TranscriptContext";
import { describeEnding } from "../lib/stepText";
import { countChangedFiles, type TranscriptItem } from "../model/items";
import { Agents } from "./Agents";
import { ChangesCard } from "./ChangesCard";
import { LiveStatus } from "./LiveStatus";
import { Message, WaitingMessage } from "./Message";
import { Reply } from "./Reply";
import { ShownImages } from "./ShownImages";
import { Steps } from "./Steps";
import { WorkFold } from "./WorkFold";

export function TranscriptItemView({ item, turns }: { item: TranscriptItem; turns: TurnOutline[] }) {
  switch (item.kind) {
    case "row":
      return <Row row={item.row} turnId={item.turnId} replyText={item.replyText} turns={turns} />;
    case "changes":
      return <ChangesCard changes={item.changes} turnId={item.turnId} />;
    case "woken":
      return <WokenBy task={item.by} />;
    case "live":
      return <LiveStatus step={item.step} delay={item.delay} sinceMs={item.sinceMs} />;
    case "waiting":
      return <WaitingMessage text={item.text} />;
    case "failed":
      return <Failure message={item.message} />;
    case "stopped":
      return <div className="text-muted-foreground">Stopped</div>;
    case "archive":
      return <ArchiveOffer />;
  }
}

function Row({
  row,
  turnId,
  replyText,
  turns,
}: {
  row: OutlineRow;
  turnId: number;
  replyText?: string;
  turns: TurnOutline[];
}) {
  switch (row.kind) {
    case "message":
      return <UserMessage draft={row.message.draft} turnId={turnId} opensTurn={row.opensTurn} turns={turns} />;
    case "text":
      return <Reply text={row.text} fullText={replyText} />;
    case "steps":
      return <Steps id={row.id} groups={row.groups} />;
    case "agents":
      return <Agents steps={row.steps} />;
    case "images":
      return <ShownImages images={row.images} />;
    case "asked":
      return <Answers answered={row.answered} />;
    case "work":
      return <WorkFold work={row} />;
  }
}

function UserMessage({
  draft: { text, attachments },
  turnId,
  opensTurn,
  turns,
}: {
  draft: Draft;
  turnId: number;
  opensTurn: boolean;
  turns: TurnOutline[];
}) {
  const { host, session, subagent } = useTranscript();
  const isBusy = session.status === "working" || session.status === "question";
  if (!opensTurn || isBusy || subagent) return <Message host={host} text={text} attachments={attachments} />;
  const target = { host, id: session.id };
  return (
    <Message
      host={host}
      text={text}
      attachments={attachments}
      undo={{
        fileCount: countChangedFiles(turns, turnId),
        undoMessages: () => void undoTurn(target, turnId, "messages"),
        undoEverything: () => void askToUndoEverything(target, turnId),
      }}
    />
  );
}

function Answers({ answered }: { answered: AnsweredQuestion[] }) {
  const { host } = useTranscript();
  return (
    <div className="flex flex-col gap-7">
      {answered.map(({ question, answer }, index) => (
        <div key={index} className="flex flex-col gap-3">
          <div className="text-base select-text">
            <RichText text={question} />
          </div>
          {answer && <Message host={host} text={answer} />}
        </div>
      ))}
    </div>
  );
}

function ArchiveOffer() {
  const { host, session } = useTranscript();
  return (
    <Button variant="outline" size="sm" onClick={() => void toggleArchived({ host, session })}>
      <Archive />
      Archive
    </Button>
  );
}

function WokenBy({ task }: { task: EndedTask }) {
  return (
    <div data-testid="woken-by" className="flex items-center gap-1.5 text-muted-foreground">
      <SquareTerminal className="size-3.5 shrink-0" />
      <span className="truncate">{describeEnding(task)}</span>
    </div>
  );
}

function Failure({ message }: { message: string }) {
  return (
    <div className="flex items-start gap-2 rounded-lg bg-destructive/10 px-3 py-2 text-destructive select-text">
      <CircleAlert className="mt-0.25 size-4 shrink-0" />
      <span className="min-w-0 break-words">{message}</span>
    </div>
  );
}
