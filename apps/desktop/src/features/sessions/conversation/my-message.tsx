import type { Attachment } from "@mino/client";
import { ActionMenu, copyAction } from "@mino/ui/components/action-menu";
import { cn } from "@mino/ui/lib/utils";

import { AttachmentThumb } from "../attachment-thumb";
import { draftFile } from "../workspace";

import { CopyButton } from "./copy-button";
import { HoverActions } from "./hover-actions";
import { MessageText } from "./message-text";
import { undoActions, type TurnUndo } from "./undo";
import { UndoButton } from "./undo-button";

type MyMessageProps = {
  host: string;
  text: string;
  attachments?: readonly Attachment[];
  isWaiting?: boolean;
  undo?: TurnUndo | null;
};

export function MyMessage({ host, text, attachments = [], isWaiting = false, undo }: MyMessageProps) {
  return (
    <ActionMenu
      groups={[text ? [copyAction("Copy message", text)] : [], undo ? undoActions(undo) : []]}
      className="group/message relative mb-2.5 flex max-w-4/5 flex-col items-end gap-2 self-end"
    >
      {attachments.length > 0 && (
        <div className="flex flex-wrap justify-end gap-2">
          {attachments.map((attachment) => (
            <AttachmentThumb key={attachment.id} host={host} file={draftFile(attachment)} />
          ))}
        </div>
      )}
      {text && (
        <div className={cn("rounded-xl bg-muted px-3.5 py-2 text-sm leading-relaxed select-text", isWaiting && "opacity-55")}>
          <MessageText text={text} />
        </div>
      )}
      <HoverActions align="end">
        {undo && <UndoButton undo={undo} />}
        {text && <CopyButton text={text} />}
      </HoverActions>
    </ActionMenu>
  );
}
