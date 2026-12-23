import { useEffect } from "preact/hooks";

import { AgentMark } from "@/components/AgentMark";
import { Changes } from "@/components/Changes";
import { Choices } from "@/components/Choices";
import { Live } from "@/components/Live";
import { answer, current, markRead, restart, start, stop, workingCount } from "@/demo/daemon";
import { type DemoSession, latestChanges, latestReply, openQuestion, toneOf } from "@/demo/model";

import css from "./CallCard.module.css";

export function CallCard() {
  useEffect(() => {
    start();
    return stop;
  }, []);

  const session = current.value;
  const isCalm = !session || toneOf(session) === "calm";
  return (
    <div class={css.call}>
      <div class={css.card} aria-live="polite" key={isCalm ? "calm" : `${session.id}-${toneOf(session)}`}>
        {isCalm ? <Calm /> : <Call session={session} />}
      </div>
      <p class={css.note}>
        <Others session={isCalm ? undefined : session} />
      </p>
    </div>
  );
}

function Call({ session }: { session: DemoSession }) {
  const question = openQuestion(session);
  return (
    <>
      <div class={css.caption}>
        <AgentMark agent={session.agent} />
        <span class={css.title}>{session.title}</span>
        <span class={css.computer}>{session.computer}</span>
      </div>
      {question && <Choices question={question} onAnswer={(text) => answer(session.id, text)} />}
      {toneOf(session) === "working" && (
        <div class={css.body}>
          <Live session={session} />
        </div>
      )}
      {toneOf(session) === "unread" && <Result session={session} />}
    </>
  );
}

function Result({ session }: { session: DemoSession }) {
  const files = latestChanges(session);
  return (
    <div class={css.body}>
      <p>{latestReply(session)}</p>
      {files.length > 0 && <Changes files={files} />}
      <button type="button" class="button small" onClick={() => markRead(session.id)}>
        Mark as read
      </button>
    </div>
  );
}

function Calm() {
  return (
    <div class={css.body}>
      <p>
        <strong>Nothing needs you.</strong>
      </p>
      <button type="button" class="button small quiet" onClick={restart}>
        Start over
      </button>
    </div>
  );
}

function Others({ session }: { session: DemoSession | undefined }) {
  const others = workingCount.value - (session?.status === "working" ? 1 : 0);
  if (others === 0) return <>A demo. Nothing runs on this page.</>;
  return (
    <>
      {others} {others === 1 ? "other is" : "others are"} still working. A demo, so nothing really runs.
    </>
  );
}
