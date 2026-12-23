import { useState } from "react";
import type { OpenQuestion } from "@mino/client";
import type { Question } from "@mino/proto";

import { rpc } from "@/shared/api/bridge";
import { useMino } from "@/shared/model/store";
import { composerKeyOf, type ComposerTarget } from "./target";

interface Progress {
  entry: number;
  answers: string[];
  picks: Record<number, string[]>;
}

export interface QuestionFlow {
  question: Question;
  step: number;
  total: number;
  picks: string[];
  goBack: () => void;
  togglePick: (label: string) => void;
  setPicks: (labels: string[]) => void;
  submit: (answer: string, picked?: string[]) => Promise<void>;
}

export function composeAnswer({ question, picks }: QuestionFlow, text: string): string {
  return question.is_multiple ? [...picks, text].filter(Boolean).join(", ") : text || (picks[0] ?? "");
}

function useOpenQuestion(target: ComposerTarget): OpenQuestion | null {
  const turns = useMino((s) => s.hydratedSessions[composerKeyOf(target)]?.turns);
  return turns?.findLast((turn) => turn.question)?.question ?? null;
}

export function useQuestionFlow(target: ComposerTarget): QuestionFlow | null {
  const open = useOpenQuestion(target);
  const [saved, setSaved] = useState<Progress | null>(null);
  if (!open || target.kind !== "session") return null;

  const { entry, questions } = open;
  const progress = saved?.entry === entry ? saved : { entry, answers: [], picks: {} };
  const step = progress.answers.length;
  const question = questions[step];
  if (!question) return null;

  const picks = progress.picks[step] ?? [];

  const togglePick = (label: string) => {
    const isPicked = picks.includes(label);
    const next = question.options
      .map((option) => option.label)
      .filter((option) => (option === label ? !isPicked : picks.includes(option)));
    setSaved({ ...progress, picks: { ...progress.picks, [step]: next } });
  };

  const setPicks = (labels: string[]) => {
    setSaved({ ...progress, picks: { ...progress.picks, [step]: labels } });
  };

  const submit = async (answer: string, picked = picks) => {
    const answers = [...progress.answers, answer];
    const isLast = answers.length === questions.length;
    setSaved({
      entry,
      answers: isLast ? progress.answers : answers,
      picks: { ...progress.picks, [step]: picked },
    });
    if (!isLast) return;
    await rpc(target.host, "sessions/answer", { id: target.session.id, entry, answers });
    setSaved({ entry, answers, picks: {} });
  };

  return {
    question,
    step,
    total: questions.length,
    picks,
    goBack: () => setSaved({ ...progress, answers: progress.answers.slice(0, step - 1) }),
    togglePick,
    setPicks,
    submit,
  };
}
