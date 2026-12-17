import { useEffect } from "react";
import { ChevronLeftIcon } from "lucide-react";

import type { Question } from "@mino/client";

import { IconButton } from "../icon-button";

import { QuestionOption } from "./question-option";

const DIGIT = /^Digit([1-9])$/;

type QuestionPanelProps = {
  question: Question;
  step: number;
  count: number;
  picks: readonly string[];
  onPick: (label: string) => void;
  onBack: () => void;
};

export function QuestionPanel({ question, step, count, picks, onPick, onBack }: QuestionPanelProps) {
  const { text, options, is_multiple: isMultiple } = question;

  useEffect(() => {
    const pickByNumber = (event: KeyboardEvent) => {
      const digit = DIGIT.exec(event.code)?.[1];
      const option = digit && options[Number(digit) - 1];
      const isTyping = event.target instanceof HTMLTextAreaElement || event.target instanceof HTMLInputElement;
      if (option && !event.metaKey && !event.ctrlKey && isTyping === event.altKey) {
        event.preventDefault();
        onPick(option.label);
      }
    };
    window.addEventListener("keydown", pickByNumber);
    return () => window.removeEventListener("keydown", pickByNumber);
  }, [options, onPick]);

  return (
    <section aria-label="Question" className="scrollbar-thin flex max-h-90 flex-col overflow-y-auto border-b p-2">
      <div className="flex min-h-7 items-start gap-2 p-2 pb-1.5">
        <h2 className="min-w-0 flex-1 text-sm font-medium select-text">{text}</h2>
        {count > 1 && (
          <div className="flex h-5 shrink-0 items-center gap-1.5 text-sm text-muted-foreground tabular-nums">
            {step > 0 && (
              <IconButton label="Previous question" className="size-6" onClick={onBack}>
                <ChevronLeftIcon />
              </IconButton>
            )}
            {step + 1} of {count}
          </div>
        )}
      </div>
      <div role={isMultiple ? "group" : "radiogroup"} aria-label={text} className="flex flex-col">
        {options.map((option, index) => (
          <QuestionOption
            key={option.label}
            option={option}
            number={index + 1}
            isMultiple={isMultiple}
            isPicked={picks.includes(option.label)}
            onPick={() => onPick(option.label)}
          />
        ))}
      </div>
    </section>
  );
}
