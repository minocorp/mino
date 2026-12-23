import { cn } from "cn";
import { RotateCcw } from "lucide-react";
import type { Attachment } from "@mino/proto";

import { ContextMenu, ContextMenuContent, ContextMenuTrigger } from "@mino/ui/components/context-menu";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@mino/ui/components/dropdown-menu";
import { copyText } from "@/shared/lib/clipboard";
import { formatCount } from "@/shared/lib/format";
import { CopyButton } from "@/shared/ui/CopyButton";
import { IconButton } from "@/shared/ui/IconButton";
import { RichText } from "@/shared/ui/RichText";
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
      <DropdownMenuItem onClick={() => copyText(text)}>Copy Message</DropdownMenuItem>
      {undo && (
        <>
          <DropdownMenuSeparator />
          <UndoItems undo={undo} />
        </>
      )}
    </>
  );

  return (
    <ContextMenu>
      <ContextMenuTrigger
        render={
          <div className="group/actions relative ml-auto w-fit max-w-4/5">
            <MessageAttachments host={host} attachments={attachments} />
            {text && <Bubble text={text} className="ml-auto w-fit" />}
            <HoverActions align="end">
              {undo && <UndoButton undo={undo} />}
              <CopyButton text={text} />
            </HoverActions>
          </div>
        }
      />
      <ContextMenuContent className="w-49">{items}</ContextMenuContent>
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
        "rounded-xl bg-secondary px-3.5 py-2 text-base wrap-anywhere break-keep whitespace-pre-wrap select-text",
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
      <IconButton label="Undo from here" size="icon-xs" onClick={undo.undoMessages}>
        {icon}
      </IconButton>
    );
  }
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <IconButton label="Undo from here" size="icon-xs">
            {icon}
          </IconButton>
        }
      />
      <DropdownMenuContent align="end" className="w-56">
        <UndoItems undo={undo} />
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function UndoItems({ undo: { fileCount, undoMessages, undoEverything } }: { undo: MessageUndo }) {
  if (fileCount === 0) return <DropdownMenuItem onClick={undoMessages}>Undo from Here</DropdownMenuItem>;
  return (
    <>
      <DropdownMenuItem onClick={undoEverything}>
        Undo Everything…
        <span className="ml-auto truncate text-xs text-muted-foreground">{formatCount(fileCount, "file")}</span>
      </DropdownMenuItem>
      <DropdownMenuItem onClick={undoMessages}>Undo Messages Only</DropdownMenuItem>
    </>
  );
}
