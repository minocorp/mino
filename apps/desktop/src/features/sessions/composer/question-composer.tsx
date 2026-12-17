import { useState } from "react";

import type { QuestionEntry } from "@mino/client";
import { useMessageScroller } from "@mino/ui/components/message-scroller";

import { notifyError } from "../notify-error";
import { useWorkspace, type FoundSession } from "../use-workspace";
import { keyOf, type SessionRef } from "../workspace";

import { answerOf, togglePick } from "./answers";
import { Composer } from "./composer";
import { QuestionPanel } from "./question-panel";
import { useSessionModel } from "./use-session-model";

type QuestionComposerProps = {
  target: SessionRef;
  found: FoundSession;
  entry: QuestionEntry;
};

export function QuestionComposer({ target, found, entry }: QuestionComposerProps) {
  const workspace = useWorkspace();
  const { scrollToEnd } = useMessageScroller();
  const model = useSessionModel(target, found);
  const [answers, setAnswers] = useState<readonly string[]>([]);
  const [picks, setPicks] = useState<Readonly<Record<number, readonly string[]>>>({});
  const step = Math.min(answers.length, entry.questions.length - 1);
  const question = entry.questions[step];
  const picked = picks[step] ?? [];
  const draftKey = `${keyOf(target)}/${entry.id}/${step}`;

  const give = (answer: string) => {
    const given = [...answers.slice(0, step), answer];
    if (given.length < entry.questions.length) {
      setAnswers(given);
      return;
    }
    workspace.hosts
      .link(target.host)
      .answer(target.id, entry.id, given)
      .then(() => scrollToEnd())
      .catch(notifyError);
  };

  const pick = (label: string) => {
    if (question.is_multiple) {
      setPicks({ ...picks, [step]: togglePick(question, picked, label) });
      return;
    }
    setPicks({ ...picks, [step]: [label] });
    workspace.changeDraft(draftKey, { text: "" });
    give(label);
  };

  return (
    <Composer
      key={draftKey}
      draftKey={draftKey}
      purpose="answer"
      placeholder={question.options.length > 0 ? "Type another answer" : "Type your answer"}
      host={target.host}
      filesRoot={found.project && { kind: "session", id: target.id }}
      hasPicks={question.is_multiple && picked.length > 0}
      onSubmit={() => give(answerOf(question, picked, workspace.draft(draftKey).text))}
      {...model}
    >
      <QuestionPanel
        question={question}
        step={step}
        count={entry.questions.length}
        picks={picked}
        onPick={pick}
        onBack={() => setAnswers(answers.slice(0, step - 1))}
      />
    </Composer>
  );
}
