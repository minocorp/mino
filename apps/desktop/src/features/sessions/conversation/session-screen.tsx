import { useState, type ReactNode } from "react";

import type { QuestionEntry } from "@mino/client";
import { ErrorBoundary } from "@mino/ui/components/error-boundary";
import { MessageScrollerProvider } from "@mino/ui/components/message-scroller";

import { QuestionComposer } from "../composer/question-composer";
import { ReplyComposer } from "../composer/reply-composer";
import { OfflineNote } from "../offline-note";
import { ReviewFailure } from "../changes/review-failure";
import { ReviewPanel } from "../changes/review-panel";
import { useSession, useTranscript } from "../use-workspace";
import type { SessionRef } from "../workspace";

import { Conversation, type ReviewTarget } from "./conversation";
import { SessionHeader } from "./session-header";
import { useDeleted } from "./use-deleted";
import { useMarkRead } from "./use-mark-read";

type SessionScreenProps = {
  target: SessionRef;
  leading: ReactNode;
  onDeleted: () => void;
};

export function SessionScreen({ target, leading, onDeleted }: SessionScreenProps) {
  const found = useSession(target);
  const transcript = useTranscript(target);
  const [review, setReview] = useState<ReviewTarget | null>(null);
  useMarkRead(found);
  useDeleted(found, onDeleted);

  if (!found) {
    return null;
  }

  const question = transcript?.entries.find(
    (entry): entry is QuestionEntry => entry.kind === "question" && entry.is_open,
  );

  return (
    <div className="flex min-h-0 flex-1">
      <MessageScrollerProvider autoScroll defaultScrollPosition="end">
        <div className="flex min-w-0 flex-1 flex-col">
          <SessionHeader found={found} leading={leading} />
          <div className="min-h-0 flex-1">
            {transcript && (
              <Conversation
                target={target}
                found={found}
                transcript={transcript}
                review={review}
                onReview={setReview}
              />
            )}
          </div>
          <div className="mx-auto w-full max-w-186 px-6 pb-4">
            {found.host.isOffline && (
              <OfflineNote host={found.host}>
                {transcript
                  ? "You can read this session now and reply when it comes back."
                  : "This session shows up here when it comes back."}
              </OfflineNote>
            )}
            {!found.host.isOffline && question && (
              <QuestionComposer key={question.id} target={target} found={found} entry={question} />
            )}
            {!found.host.isOffline && !question && <ReplyComposer target={target} found={found} />}
          </div>
        </div>
      </MessageScrollerProvider>
      {review && (
        <ErrorBoundary key={review.turn} fallback={() => <ReviewFailure onClose={() => setReview(null)} />}>
          <ReviewPanel target={target} review={review} onClose={() => setReview(null)} />
        </ErrorBoundary>
      )}
    </div>
  );
}
