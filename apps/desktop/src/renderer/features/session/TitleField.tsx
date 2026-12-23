import { type KeyboardEvent, useEffect, useRef, useState } from "react";

export function TitleField({ title, onDone }: { title: string; onDone: (next: string) => void }) {
  const [text, setText] = useState(title);
  const inputRef = useRef<HTMLInputElement>(null);
  const isDone = useRef(false);

  useEffect(() => {
    inputRef.current?.select();
  }, []);

  const finish = (next: string) => {
    if (isDone.current) return;
    isDone.current = true;
    onDone(next);
  };

  const handleKeyDown = (event: KeyboardEvent) => {
    if (event.nativeEvent.isComposing) return;
    if (event.key === "Enter") finish(text);
    if (event.key === "Escape") finish(title);
  };

  return (
    <input
      ref={inputRef}
      autoFocus
      type="text"
      aria-label="Session name"
      value={text}
      onChange={(event) => setText(event.target.value)}
      onBlur={() => finish(text)}
      onKeyDown={handleKeyDown}
      className="h-6 w-full rounded-sm bg-background px-1.5 text-ui shadow-[inset_0_0_0_1px_var(--ring)] outline-none"
    />
  );
}
