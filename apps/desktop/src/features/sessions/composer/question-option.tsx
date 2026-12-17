import { CheckIcon } from "lucide-react";

import type { QuestionOption as Option } from "@mino/client";
import { cn } from "@mino/ui/lib/utils";

type QuestionOptionProps = {
  option: Option;
  number: number;
  isMultiple: boolean;
  isPicked: boolean;
  onPick: () => void;
};

export function QuestionOption({ option, number, isMultiple, isPicked, onPick }: QuestionOptionProps) {
  return (
    <button
      type="button"
      role={isMultiple ? "checkbox" : "radio"}
      aria-checked={isPicked}
      onClick={onPick}
      className="flex items-start gap-2.5 rounded-md p-2 text-left text-sm outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring/50"
    >
      <span
        aria-hidden
        className={cn(
          "flex size-5 shrink-0 items-center justify-center rounded-sm text-xs",
          isMultiple ? "border border-input" : "bg-muted text-muted-foreground",
          isPicked && "border-primary bg-primary text-primary-foreground",
        )}
      >
        {isMultiple ? isPicked && <CheckIcon className="size-3.5" /> : number}
      </span>
      <span className="flex min-w-0 flex-col">
        {option.label}
        {option.description && <span className="text-muted-foreground">{option.description}</span>}
      </span>
    </button>
  );
}
