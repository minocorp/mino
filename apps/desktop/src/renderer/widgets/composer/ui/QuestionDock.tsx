import { cn } from "cn";
import { Check, ChevronLeft } from "lucide-react";
import type { ReactNode } from "react";

import { RichText } from "@/entities/session";
import { IconButton } from "@/shared/ui/IconButton";
import type { QuestionFlow } from "../model/useQuestionFlow";

export function QuestionDock({ flow, onPick }: { flow: QuestionFlow; onPick: (label: string) => void }) {
  const { question, step, total, picks, goBack } = flow;
  return (
    <div data-testid="question-dock" className="max-h-[min(--spacing(90),50dvh)] overflow-y-auto border-b border-border p-3">
      <div className="flex items-start gap-2 px-1 pt-0.5 pb-3">
        <div className="flex-1 text-base font-semibold select-text">
          <RichText text={question.text} />
        </div>
        {total > 1 && (
          <div className="flex h-5.5 shrink-0 items-center gap-1 text-xs text-muted-foreground tabular-nums">
            {step > 0 && (
              <IconButton label="Previous question" size="icon-xs" onClick={goBack}>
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
            className="row mb-1.5 w-full items-start gap-2 rounded-lg bg-state-hover p-2 last:mb-0 hover:bg-state-selected"
          >
            <OptionMark isPicked={isPicked} isMultiple={question.is_multiple}>
              {index + 1}
            </OptionMark>
            <span className="min-w-0 flex-1">
              <span className="font-medium">{label}</span>
              {description && <span className="block text-xs text-muted-foreground">{description}</span>}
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
        "flex size-5 shrink-0 items-center justify-center rounded-sm text-xs font-medium tabular-nums transition-colors",
        isPicked ? "bg-primary text-primary-foreground" : "bg-state-selected text-muted-foreground",
      )}
    >
      {isPicked && isMultiple ? <Check className="size-3" /> : children}
    </span>
  );
}
