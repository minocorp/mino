import { useRef, useState, type KeyboardEvent } from "react";

import { isComposing } from "../is-composing";

type TitleFieldProps = {
  title: string;
  onDone: (title: string) => void;
};

export function TitleField({ title, onDone }: TitleFieldProps) {
  const [text, setText] = useState(title);
  const isDone = useRef(false);

  const finish = (chosen: string) => {
    if (!isDone.current) {
      isDone.current = true;
      onDone(chosen);
    }
  };

  const takeKey = (event: KeyboardEvent) => {
    if (isComposing(event)) {
      return;
    }
    if (event.key === "Enter") {
      finish(text);
    } else if (event.key === "Escape") {
      finish(title);
    }
  };

  return (
    <input
      autoFocus
      aria-label="Session name"
      value={text}
      onChange={(event) => setText(event.target.value)}
      onFocus={(event) => event.target.select()}
      onBlur={() => finish(text)}
      onKeyDown={takeKey}
      className="-ml-1 h-5 min-w-0 flex-1 rounded-sm bg-background px-1 ring-1 ring-foreground/30 outline-none"
    />
  );
}
