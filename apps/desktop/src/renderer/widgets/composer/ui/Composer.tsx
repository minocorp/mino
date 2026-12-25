import { EditorContent } from "@tiptap/react";
import { type CSSProperties, useEffect, useState } from "react";

import {
  attachFiles,
  attachImageFromWeb,
  removeAttachment,
  retryAttachment,
  useAttachments,
} from "@/entities/draft";
import { focusedTitleField } from "@/entities/session";
import { stopSession } from "@/features/stop-session";
import { showError, showToast } from "@/shared/lib/toast";
import { minoStore } from "@/shared/model/store";
import { type Delivery, sendMessage } from "../api/sendMessage";
import { readText } from "../lib/draftDocument";
import { namePastedFiles } from "../lib/pastedFiles";
import { focusEnd } from "../model/focusEnd";
import { attachmentKeyOf, composerKeyOf, type ComposerTarget, projectIdOf } from "../model/target";
import { useAgentChoice } from "../model/useAgentChoice";
import { useComposerEditor } from "../model/useComposerEditor";
import { useFileDrop } from "../model/useFileDrop";
import { useLimits } from "../model/useLimits";
import { composeAnswer, type QuestionFlow, useQuestionFlow } from "../model/useQuestionFlow";
import { useSuggestions } from "../model/useSuggestions";
import { useTypeAnywhere } from "../model/useTypeAnywhere";
import { AddMenu } from "./AddMenu";
import { AgentNotice } from "./AgentNotice";
import { AttachmentStrip } from "./AttachmentStrip";
import { BackgroundTasks } from "./BackgroundTasks";
import { DropHint } from "./DropHint";
import { LimitNotice } from "./LimitNotice";
import { ModelPicker } from "./ModelPicker";
import { QuestionDock } from "./QuestionDock";
import { QueuedMessages } from "./QueuedMessages";
import { SubmitButtons } from "./SubmitButtons";
import { SuggestionList } from "./SuggestionList";
import { UsageMeter } from "./UsageMeter";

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
  const usageAgent = session?.agent ?? choice?.agent;
  const { limits } = useLimits(host, usageAgent);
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
      const names = attachments.map(({ name }) => name);
      if (!isAnswering) addFiles(namePastedFiles(files, names));
      return !isAnswering;
    },
    onDropImage: (url) => {
      if (!isAnswering) void attachImageFromWeb(host, attachmentKey, url);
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
    if (!flow || !option || isSending) return false;
    if (flow.question.is_multiple) flow.togglePick(option.label);
    else flow.setPicks([option.label]);
    return true;
  };

  useTypeAnywhere(editor, {
    pickDigit,
    unpickDigit: () => flow && !flow.question.is_multiple && flow.setPicks([]),
    confirm: () => {
      if (!flow?.picks.length || !canSend) return false;
      void submit("queue");
      return true;
    },
  });

  useEffect(() => {
    if (isAnswering) return;
    const frame = requestAnimationFrame(() => {
      if (!focusedTitleField()) focusEnd(editor);
    });
    return () => cancelAnimationFrame(frame);
  }, [editor, isAnswering]);

  const drag = useFileDrop(!isAnswering, ({ files, folderCount }) => {
    if (files.length > 0) addFiles(files);
    if (folderCount > 0) showToast({ title: "Folders can’t be attached", detail: "Type @ to mention files instead." });
    focusEnd(editor);
  });

  return (
    <div className="relative z-10 w-full">
      <SuggestionList
        editor={editor}
        items={suggestions.items}
        index={suggestions.index}
        onHover={suggestions.setIndex}
        onPick={suggestions.pick}
      />
      {missing && <AgentNotice catalogs={missing.catalogs} onCheck={missing.check} />}
      <div className="@container mx-4 rounded-t-lg bg-secondary p-1 empty:hidden">
        <LimitNotice host={host} agent={choice?.agent} />
        {session && <BackgroundTasks host={host} session={session} />}
        {session && <QueuedMessages host={host} session={session} />}
      </div>
      <div className="surface-raised relative" style={target.kind === "new" ? NEW_SESSION_STYLE : undefined}>
        {drag && <DropHint drag={drag} canDrop={!isAnswering} />}
        {flow && <QuestionDock flow={flow} onPick={pickOption} />}
        <AttachmentStrip
          host={host}
          attachments={attachments}
          onRemove={(id) => removeAttachment(attachmentKey, id)}
          onRetry={(attachment) => void retryAttachment(host, attachmentKey, attachment)}
        />
        <EditorContent editor={editor} className="px-4 pt-3" />
        <div className="@container flex items-center p-2">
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
              {(session?.context || limits.length > 0) && usageAgent && (
                <UsageMeter host={host} agent={usageAgent} context={session?.context} />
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
    <span className="pl-1.5 text-xs text-muted-foreground">
      {optionCount === 1 ? "Press 1" : `Press 1–${optionCount}`}, then Return, or type your own
    </span>
  );
}
