import type { ReactNode } from "react";

import type { QuestionEntry } from "@mino/client";
import { MessageScrollerProvider } from "@mino/ui/components/message-scroller";
import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from "@mino/ui/components/resizable";
import { useHotkey } from "@mino/ui/hooks/use-hotkey";

import { QuestionComposer } from "../composer/question-composer";
import { ReplyComposer } from "../composer/reply-composer";
import { OfflineNote } from "../offline-note";
import { reviewedTurn } from "../panel/panel-state";
import { PanelToggle } from "../panel/panel-toggle";
import { SidePanel } from "../panel/side-panel";
import { usePanel } from "../panel/use-panel";
import { useSession, useTranscript } from "../use-workspace";
import type { SessionRef } from "../workspace";

import { Conversation } from "./conversation";
import { SessionHeader } from "./session-header";
import { useDeleted } from "./use-deleted";
import { useMarkRead } from "./use-mark-read";

type SessionScreenProps = {
  target: SessionRef;
  leading: ReactNode;
  onDeleted: () => void;
};

const CONVERSATION_MIN_WIDTH = 420;
const PANEL_MIN_WIDTH = 320;
const PANEL_MAX_WIDTH = "70%";

export function SessionScreen({ target, leading, onDeleted }: SessionScreenProps) {
  const found = useSession(target);
  const transcript = useTranscript(target);
  const controls = usePanel(target, found?.host.name ?? target.host);
  useMarkRead(found);
  useDeleted(found, onDeleted);
  useHotkey("j", found ? controls.toggle : null);
  useHotkey("t", found && !found.host.isOffline ? controls.openTerminal : null);

  if (!found) {
    return null;
  }

  const { panel } = controls;
  const question = transcript?.entries.find(
    (entry): entry is QuestionEntry => entry.kind === "question" && entry.is_open,
  );

  return (
    <ResizablePanelGroup orientation="horizontal" className="min-h-0 flex-1" onLayoutChanged={controls.saveWidth}>
      <ResizablePanel id="conversation" minSize={CONVERSATION_MIN_WIDTH}>
        <MessageScrollerProvider autoScroll defaultScrollPosition="end">
          <div className="flex h-full min-w-0 flex-col">
            <SessionHeader
              found={found}
              leading={leading}
              trailing={<PanelToggle isOpen={panel.isOpen} onToggle={controls.toggle} />}
            />
            <div className="min-h-0 flex-1">
              {transcript && (
                <Conversation
                  target={target}
                  found={found}
                  transcript={transcript}
                  reviewedTurn={reviewedTurn(panel)}
                  onReview={controls.review}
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
      </ResizablePanel>
      {panel.isOpen && (
        <>
          <ResizableHandle />
          <ResizablePanel
            id="panel"
            defaultSize={controls.width}
            minSize={PANEL_MIN_WIDTH}
            maxSize={PANEL_MAX_WIDTH}
            groupResizeBehavior="preserve-pixel-size"
            onResize={controls.trackWidth}
          >
            <SidePanel target={target} found={found} transcript={transcript} controls={controls} />
          </ResizablePanel>
        </>
      )}
    </ResizablePanelGroup>
  );
}
