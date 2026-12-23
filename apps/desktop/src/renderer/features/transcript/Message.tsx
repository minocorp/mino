import { RotateCcw } from "lucide-react";
import type { Attachment } from "@mino/proto";

import { CopyButton } from "@/components/CopyButton";
import { RichText } from "@/components/RichText";
import { IconButton } from "@/components/ui/button";
import { ContextMenu, Menu, MenuDivider, MenuItem } from "@/components/ui/menu";
import { copyText } from "@/lib/clipboard";
import { cn } from "@/lib/cn";
import { formatCount } from "@/lib/format";
import { HoverActions } from "./HoverActions";
import { MessageAttachments } from "./MessageAttachments";

const NO_ATTACHMENTS: Attachment[] = [];

interface MessageUndo {
  fileCount: number;
  undoMessages: () => void;
  undoEverything: () => void;
}

export function Message({
  text,
  host,
  attachments = NO_ATTACHMENTS,
  undo,
}: {
  text: string;
  host: string;
  attachments?: Attachment[];
  undo?: MessageUndo;
}) {
  const items = (
    <>
      <MenuItem title="Copy Message" onClick={() => copyText(text)} />
      {undo && (
        <>
          <MenuDivider />
          <UndoItems undo={undo} />
        </>
      )}
    </>
  );

  return (
    <ContextMenu items={items}>
      <div className="group/actions relative ml-auto w-fit max-w-4/5">
        <MessageAttachments host={host} attachments={attachments} />
        {text && <Bubble text={text} className="ml-auto w-fit" />}
        <HoverActions align="end">
          {undo && <UndoButton undo={undo} />}
          <CopyButton text={text} />
        </HoverActions>
      </div>
    </ContextMenu>
  );
}

export function WaitingMessage({ text }: { text: string }) {
  return <Bubble text={text} className="ml-auto w-fit max-w-4/5 text-muted-foreground" />;
}

function Bubble({ text, className }: { text: string; className?: string }) {
  return (
    <div
      className={cn(
        "rounded-xl bg-secondary px-3.5 py-2 text-body wrap-anywhere break-keep whitespace-pre-wrap select-text",
        className,
      )}
    >
      <RichText text={text} />
    </div>
  );
}

function UndoButton({ undo }: { undo: MessageUndo }) {
  const icon = <RotateCcw />;
  if (undo.fileCount === 0) {
    return (
      <IconButton label="Undo from here" size="sm" onClick={undo.undoMessages}>
        {icon}
      </IconButton>
    );
  }
  return (
    <Menu
      align="end"
      className="w-56"
      trigger={
        <IconButton label="Undo from here" size="sm">
          {icon}
        </IconButton>
      }
    >
      <UndoItems undo={undo} />
    </Menu>
  );
}

function UndoItems({ undo: { fileCount, undoMessages, undoEverything } }: { undo: MessageUndo }) {
  if (fileCount === 0) return <MenuItem title="Undo from Here" onClick={undoMessages} />;
  return (
    <>
      <MenuItem title="Undo Everything…" note={formatCount(fileCount, "file")} onClick={undoEverything} />
      <MenuItem title="Undo Messages Only" onClick={undoMessages} />
    </>
  );
}
