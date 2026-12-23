import { Check, ChevronLeft } from "lucide-react";
import type { ReactNode } from "react";

import { RichText } from "@/components/RichText";
import { IconButton } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import type { QuestionFlow } from "./useQuestionFlow";

export function QuestionDock({ flow, onPick }: { flow: QuestionFlow; onPick: (label: string) => void }) {
  const { question, step, total, picks, goBack } = flow;
  return (
    <div data-testid="question-dock" className="max-h-90 overflow-y-auto border-b border-border p-2">
      <div className="flex items-start gap-2 px-2 pt-1.5 pb-2">
        <div className="flex-1 text-body font-medium select-text">
          <RichText text={question.text} />
        </div>
        {total > 1 && (
          <div className="flex h-5.5 shrink-0 items-center gap-1 text-label text-muted-foreground tabular-nums">
            {step > 0 && (
              <IconButton label="Previous question" size="sm" onClick={goBack}>
                <ChevronLeft />
              </IconButton>
            )}
            {step + 1} of {total}
          </div>
        )}
      </div>
      {question.options.map(({ label, description }, index) => {
        const isPicked = picks.includes(label);
        return (
          <button
            key={label}
            type="button"
            aria-pressed={isPicked}
            onClick={() => onPick(label)}
            className="row w-full items-start gap-2.5 rounded-lg p-2"
          >
            <OptionMark isPicked={isPicked} isMultiple={question.is_multiple}>
              {index + 1}
            </OptionMark>
            <span className="min-w-0 flex-1">
              {label}
              {description && <span className="block text-label text-muted-foreground">{description}</span>}
            </span>
          </button>
        );
      })}
    </div>
  );
}

function OptionMark({
  isPicked,
  isMultiple,
  children,
}: {
  isPicked: boolean;
  isMultiple: boolean;
  children: ReactNode;
}) {
  return (
    <span
      className={cn(
        "flex size-4.5 shrink-0 items-center justify-center rounded-sm text-caption font-medium tabular-nums transition-colors",
        isPicked ? "bg-primary text-primary-foreground" : "bg-state-selected text-muted-foreground",
      )}
    >
      {isPicked && isMultiple ? <Check className="size-3" /> : children}
    </span>
  );
}
