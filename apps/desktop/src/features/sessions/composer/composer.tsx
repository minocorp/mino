import { useEffect, useId, type ClipboardEvent, type DragEvent, type KeyboardEvent, type ReactNode } from "react";

import type { AgentCatalog, FilesRoot, ModelChoice } from "@mino/client";

import { AttachmentThumb } from "../attachment-thumb";
import { isComposing } from "../is-composing";
import { notifyError } from "../notify-error";
import { useDraft, useWorkspace } from "../use-workspace";

import { ModelMenu } from "./model-menu";
import { PlusMenu } from "./plus-menu";
import { SendButton } from "./send-button";
import { SuggestionList, suggestionId } from "./suggestion-list";
import { isFreeTarget, startsTyping } from "./type-to-focus";
import { beginCommand, beginMention } from "./trigger";
import { useSuggestions } from "./use-suggestions";
import { useWriting } from "./use-writing";

type ComposerProps = {
  draftKey: string;
  purpose: "message" | "answer";
  placeholder: string;
  host: string;
  filesRoot: FilesRoot | null;
  catalogs: readonly AgentCatalog[];
  choice: ModelChoice | null;
  onChoose: (choice: ModelChoice) => void;
  hasPicks?: boolean;
  isBusy?: boolean;
  onSubmit: () => void;
  onStop?: () => void;
  children?: ReactNode;
};

export function Composer({
  draftKey,
  purpose,
  placeholder,
  host,
  filesRoot,
  catalogs,
  choice,
  onChoose,
  hasPicks = false,
  isBusy = false,
  onSubmit,
  onStop,
  children,
}: ComposerProps) {
  const workspace = useWorkspace();
  const listId = useId();
  const { files } = useDraft(draftKey);
  const { box, writing, moveCaret, write } = useWriting(draftKey);
  const isMessage = purpose === "message";
  const commands = (isMessage && catalogs.find(({ agent }) => agent === choice?.agent)?.commands) || [];
  const suggestions = useSuggestions({ host, root: filesRoot, commands, writing, onWrite: write });
  const isSuggesting = suggestions.list.length > 0;
  const hasContent = hasPicks || files.length > 0 || writing.text.trim() !== "";
  const canSend = choice !== null && hasContent && !isBusy;

  useEffect(() => {
    const focusOnTyping = (event: globalThis.KeyboardEvent) => {
      if (startsTyping(event, !isMessage) && isFreeTarget(event.target)) {
        box.current?.focus();
      }
    };
    window.addEventListener("keydown", focusOnTyping);
    return () => window.removeEventListener("keydown", focusOnTyping);
  }, [box, isMessage]);

  const addFiles = (picked: Iterable<File>) => {
    workspace.attachFiles(draftKey, host, picked).catch(notifyError);
  };

  const takeTransfer = (event: ClipboardEvent | DragEvent, transfer: DataTransfer) => {
    if (isMessage && transfer.files.length > 0) {
      event.preventDefault();
      addFiles([...transfer.files]);
    }
  };

  const takeKey = (event: KeyboardEvent) => {
    if (isComposing(event)) {
      return;
    }
    const isSending = event.key === "Enter" && !event.shiftKey;
    if (suggestions.takeKey(event)) {
      event.preventDefault();
    } else if (isSending) {
      event.preventDefault();
      if (canSend) {
        onSubmit();
      }
    }
  };

  return (
    <div
      className="relative"
      onDragOver={(event) => event.preventDefault()}
      onDrop={(event) => takeTransfer(event, event.dataTransfer)}
    >
      {isSuggesting && <SuggestionList id={listId} suggestions={suggestions} />}
      <div className="overflow-hidden rounded-xl border border-input bg-card transition-colors focus-within:border-foreground/30">
        {children}
        {files.length > 0 && (
          <div className="flex flex-wrap gap-2 px-4 pt-3">
            {files.map((file) => (
              <AttachmentThumb key={file.key} file={file} onRemove={() => workspace.removeFile(draftKey, file.key)} />
            ))}
          </div>
        )}
        <textarea
          ref={box}
          aria-label={placeholder}
          aria-autocomplete="list"
          aria-controls={isSuggesting ? listId : undefined}
          aria-activedescendant={isSuggesting ? suggestionId(listId, suggestions.active) : undefined}
          autoFocus={isMessage}
          placeholder={placeholder}
          value={writing.text}
          onChange={({ target }) => {
            workspace.changeDraft(draftKey, { text: target.value });
            moveCaret(target.selectionStart);
          }}
          onSelect={({ currentTarget }) => moveCaret(currentTarget.selectionStart)}
          onKeyDown={takeKey}
          onPaste={(event) => takeTransfer(event, event.clipboardData)}
          className="scrollbar-thin block field-sizing-content max-h-60 min-h-16 w-full resize-none bg-transparent px-4 pt-3 pb-1 text-sm leading-relaxed outline-none placeholder:text-muted-foreground"
        />
        <div className="flex items-center gap-1 p-1.5">
          {(isMessage || filesRoot) && (
            <PlusMenu
              box={box}
              onFiles={isMessage ? addFiles : undefined}
              onMention={filesRoot ? () => write(beginMention(writing)) : undefined}
              onCommand={commands.length > 0 ? () => write(beginCommand(writing)) : undefined}
            />
          )}
          <div className="ml-auto flex min-w-0 items-center gap-1.5">
            {catalogs.length > 0 && <ModelMenu catalogs={catalogs} choice={choice} onChoose={onChoose} />}
            <SendButton canSend={canSend} isBusy={isBusy} onSend={onSubmit} onStop={onStop} />
          </div>
        </div>
      </div>
    </div>
  );
}
