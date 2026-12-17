import type { Question } from "@mino/client";

export function answerOf(question: Question, picks: readonly string[], typed: string): string {
  const own = typed.trim();
  if (!question.is_multiple) {
    return own || (picks[0] ?? "");
  }
  return [...picks, own].filter(Boolean).join(", ");
}

export function togglePick(question: Question, picks: readonly string[], label: string): string[] {
  if (!picks.includes(label)) {
    return question.options.map((option) => option.label).filter((known) => known === label || picks.includes(known));
  }
  return picks.filter((known) => known !== label);
}
