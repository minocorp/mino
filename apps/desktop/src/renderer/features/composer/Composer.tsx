import { EditorContent } from "@tiptap/react";
import { type CSSProperties, type DragEvent, useEffect, useState } from "react";

import { attachFiles } from "@/actions/attachments";
import { stopSession } from "@/actions/sessions";
import { focusedTitleField } from "@/lib/titleField";
import { removeAttachment, useAttachments } from "@/state/attachments";
import { minoStore } from "@/state/store";
import { showError } from "@/state/toasts";
import { AddMenu } from "./AddMenu";
import { AgentNotice } from "./AgentNotice";
import { AttachmentStrip } from "./AttachmentStrip";
import { readText } from "./draftDocument";
import { focusEnd } from "./focusEnd";
import { ModelPicker } from "./ModelPicker";
import { QuestionDock } from "./QuestionDock";
import { QueuedMessages } from "./QueuedMessages";
import { type Delivery, sendMessage } from "./sendMessage";
import { SubmitButtons } from "./SubmitButtons";
import { SuggestionList } from "./SuggestionList";
import { attachmentKeyOf, type ComposerTarget, composerKeyOf, projectIdOf } from "./target";
import { useAgentChoice } from "./useAgentChoice";
import { useComposerEditor } from "./useComposerEditor";
import { composeAnswer, type QuestionFlow, useQuestionFlow } from "./useQuestionFlow";
import { useSuggestions } from "./useSuggestions";
import { useTypeAnywhere } from "./useTypeAnywhere";

const NEW_SESSION_STYLE = { "--editor-min-height": "44px" } as CSSProperties;

function placeholderFor(target: ComposerTarget, flow: QuestionFlow | null): string {
  if (flow) return flow.question.options.length > 0 ? "Or write another answer…" : "Write your answer…";
  return target.kind === "new" ? "Ask anything…" : "Reply…";
}

export function Composer({ target }: { target: ComposerTarget }) {
  const { host } = target;
  const session = target.kind === "session" ? target.session : null;
  const isRunning = session?.status === "working";
  const draftKey = composerKeyOf(target);
  const attachmentKey = attachmentKeyOf(target);

  const [isSending, setIsSending] = useState(false);
  const { catalogs, choice, setChoice, commands, missing } = useAgentChoice(target);
  const attachments = useAttachments(attachmentKey);
  const flow = useQuestionFlow(target);
  const isAnswering = flow !== null;

  const addFiles = (files: File[]) => void attachFiles(host, attachmentKey, files);

  const { editor, isEmpty } = useComposerEditor({
    draftKey,
    placeholder: placeholderFor(target, flow),
    onKeyDown: (event) => {
      if (event.altKey && pickDigit(Number(event.code.replace("Digit", "")))) return true;
      if (suggestions.handleKey(event.key)) return true;
      if (event.key !== "Enter" || event.shiftKey) return false;
      void submit(event.altKey ? "queue" : "steer");
      return true;
    },
    onPasteFiles: (files) => {
      if (!isAnswering) addFiles(files);
      return !isAnswering;
    },
  });
  const suggestions = useSuggestions(editor, target, isAnswering ? [] : commands);

  const isUploading = attachments.some((attachment) => !attachment.uploaded);
  const hasMessage = !isEmpty || attachments.length > 0;
  const hasAnswer = !isEmpty || Boolean(flow?.picks.length);
  const canSend = !isSending && !isUploading && (isAnswering ? hasAnswer : hasMessage && choice !== null);

  const canStop = isRunning && !isAnswering && !hasMessage && !isSending;

  const stop = () => {
    if (session) void stopSession({ host, id: session.id });
  };

  const send = async (work: () => Promise<void>) => {
    setIsSending(true);
    try {
      await work();
      minoStore.getState().clearDraft(draftKey);
    } catch (error) {
      showError(error);
    } finally {
      setIsSending(false);
    }
  };

  const submit = async (delivery: Delivery) => {
    if (canStop) stop();
    if (!canSend) return;
    const text = readText(editor).trim();
    if (flow) {
      await send(() => flow.submit(composeAnswer(flow, text)));
      return;
    }
    if (!choice) return;
    const uploaded = attachments.flatMap((attachment) => attachment.uploaded ?? []);
    await send(() => sendMessage(target, { text, attachments: uploaded, choice, delivery }));
  };

  const pickOption = (label: string) => {
    if (!flow || isSending) return;
    if (flow.question.is_multiple) flow.togglePick(label);
    else void send(() => flow.submit(label, [label]));
  };

  const pickDigit = (digit: number): boolean => {
    const option = flow?.question.options[digit - 1];
    if (option) pickOption(option.label);
    return option !== undefined;
  };

  useTypeAnywhere(editor, pickDigit);

  useEffect(() => {
    if (isAnswering) return;
    const frame = requestAnimationFrame(() => {
      if (!focusedTitleField()) focusEnd(editor);
    });
    return () => cancelAnimationFrame(frame);
  }, [editor, isAnswering]);

  const handleDrop = (event: DragEvent) => {
    event.preventDefault();
    if (!isAnswering) addFiles([...event.dataTransfer.files]);
  };

  return (
    <div className="relative z-10 w-full" onDragOver={(event) => event.preventDefault()} onDrop={handleDrop}>
      <SuggestionList
        editor={editor}
        items={suggestions.items}
        index={suggestions.index}
        onHover={suggestions.setIndex}
        onPick={suggestions.pick}
      />
      {missing && <AgentNotice catalogs={missing.catalogs} onCheck={missing.check} />}
      {session && <QueuedMessages host={host} session={session} />}
      <div className="surface-raised" style={target.kind === "new" ? NEW_SESSION_STYLE : undefined}>
        {flow && <QuestionDock flow={flow} onPick={pickOption} />}
        <AttachmentStrip attachments={attachments} onRemove={(id) => removeAttachment(attachmentKey, id)} />
        <EditorContent editor={editor} className="px-4 pt-3.5" />
        <div className="@container flex items-center p-2.5">
          {isAnswering ? (
            <AnswerHint optionCount={flow.question.options.length} />
          ) : (
            <>
              <AddMenu
                editor={editor}
                canMention={projectIdOf(target) !== null}
                canRunCommand={commands.length > 0}
                onAddFiles={addFiles}
              />
              {catalogs.length > 0 && (
                <ModelPicker
                  catalogs={catalogs}
                  choice={choice}
                  onChoose={setChoice}
                  finalFocus={() => editor.view.dom}
                />
              )}
            </>
          )}
          <div className="ml-auto flex shrink-0 items-center gap-1.5">
            <SubmitButtons
              canSend={canSend}
              canStop={canStop}
              canQueue={canSend && isRunning && !isAnswering}
              isSending={isSending}
              onSubmit={(delivery) => void submit(delivery)}
              onStop={stop}
            />
          </div>
        </div>
      </div>
    </div>
  );
}

function AnswerHint({ optionCount }: { optionCount: number }) {
  if (optionCount === 0) return null;
  return (
    <span className="pl-1.5 text-label text-muted-foreground">
      {optionCount === 1 ? "Press 1" : `Press 1–${optionCount}`} or type your own
    </span>
  );
}
