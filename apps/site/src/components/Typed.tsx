import { useSignal } from "@preact/signals";
import { useEffect, useRef } from "preact/hooks";

import css from "./Typed.module.css";

const LETTER_MS = 26;

export function Typed({ text }: { text: string }) {
  const root = useRef<HTMLSpanElement>(null);
  const shown = useSignal(text.length);

  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let typing: ReturnType<typeof setInterval> | undefined;
    const watcher = new IntersectionObserver(
      ([entry]) => {
        if (!entry!.isIntersecting) return;
        watcher.disconnect();
        typing = setInterval(() => {
          shown.value += 1;
          if (shown.value >= text.length) clearInterval(typing);
        }, LETTER_MS);
      },
      { rootMargin: "0px 0px -12% 0px" },
    );
    shown.value = 0;
    watcher.observe(root.current!);
    return () => {
      watcher.disconnect();
      clearInterval(typing);
    };
  }, [text]);

  const isTyping = shown.value < text.length;
  return (
    <span ref={root}>
      <span class={css.spoken}>{text}</span>
      <span aria-hidden="true">
        {text.slice(0, shown.value)}
        {isTyping && <span class={css.caret} />}
        <span class={css.ahead}>{text.slice(shown.value)}</span>
      </span>
    </span>
  );
}
