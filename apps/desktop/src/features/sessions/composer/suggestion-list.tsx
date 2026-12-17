import { SuggestionRow } from "./suggestion-row";
import type { Suggestions } from "./use-suggestions";

type SuggestionListProps = {
  id: string;
  suggestions: Suggestions;
};

export function SuggestionList({ id, suggestions: { title, list, active, pick } }: SuggestionListProps) {
  return (
    <div
      id={id}
      role="listbox"
      aria-label={title}
      className="scrollbar-thin absolute inset-x-0 bottom-full z-10 mb-2 flex max-h-50 flex-col overflow-y-auto rounded-xl border border-input bg-popover p-1 text-popover-foreground shadow-lg"
    >
      {list.map((suggestion, index) => (
        <SuggestionRow
          key={suggestion.value}
          id={suggestionId(id, index)}
          suggestion={suggestion}
          isActive={index === active}
          onPick={() => pick(suggestion)}
        />
      ))}
    </div>
  );
}

export function suggestionId(list: string, index: number): string {
  return `${list}-${index}`;
}
