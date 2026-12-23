import { useLayoutEffect, useRef } from "preact/hooks";

import { Changes } from "@/components/Changes";
import { Live } from "@/components/Live";
import { LineCounts } from "@/components/Status";
import type { DemoEntry, DemoSession } from "@/demo/model";
import { stepWords } from "@/demo/words";

import css from "./Transcript.module.css";

export function Transcript({ session }: { session: DemoSession }) {
  const scroller = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    scroller.current?.scrollTo({ top: scroller.current.scrollHeight });
  }, [session.id, session.entries]);

  return (
    <div ref={scroller} class={css.transcript}>
      <div class={css.entries}>
        {session.entries.map((entry, index) => (
          <Entry key={index} entry={entry} />
        ))}
        {session.status === "working" && <Live session={session} />}
      </div>
    </div>
  );
}

function Entry({ entry }: { entry: DemoEntry }) {
  switch (entry.kind) {
    case "message":
      return <p class={css.message}>{entry.text}</p>;
    case "text":
      return <p class={css.text}>{entry.text}</p>;
    case "changes":
      return <Changes files={entry.files} />;
    case "question":
      if (entry.answer === undefined) return null;
      return (
        <>
          <p class={css.asked}>{entry.question.text}</p>
          <p class={css.message}>{entry.answer}</p>
        </>
      );
    case "step": {
      if (entry.status === "running") return null;
      const { verb, target } = stepWords(entry);
      return (
        <p class={css.step}>
          <span>{verb}</span>
          <span class={css.target}>{target}</span>
          <LineCounts files={[{ added: entry.added ?? 0, removed: entry.removed ?? 0 }]} />
        </p>
      );
    }
  }
}
