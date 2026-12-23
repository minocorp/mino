import { type KeyboardEvent, useEffect, useRef, useState } from "react";

const TITLE_MAX_LENGTH = 80;

export function TitleField({
  title,
  onDone,
}: {
  title: string;
  onDone: (next: string, end: { byKey: boolean }) => void;
}) {
  const [initial] = useState(title);
  const [text, setText] = useState(title);
  const inputRef = useRef<HTMLInputElement>(null);
  const isDone = useRef(false);

  useEffect(() => {
    inputRef.current?.select();
  }, []);

  const finish = (next: string, byKey: boolean) => {
    if (isDone.current) return;
    isDone.current = true;
    onDone(next === initial ? title : next, { byKey });
  };

  const handleKeyDown = (event: KeyboardEvent) => {
    if (event.nativeEvent.isComposing) return;
    if (event.key !== "Enter" && event.key !== "Escape") return;
    event.preventDefault();
    finish(event.key === "Enter" ? text : title, true);
  };

  return (
    <input
      ref={inputRef}
      autoFocus
      type="text"
      data-title-field
      maxLength={TITLE_MAX_LENGTH}
      aria-label="Session name"
      value={text}
      onChange={(event) => setText(event.target.value)}
      onBlur={() => finish(text, false)}
      onKeyDown={handleKeyDown}
      className="h-6 w-full rounded-sm bg-background px-1.5 text-ui shadow-[inset_0_0_0_1px_var(--ring)] outline-none"
    />
  );
}
