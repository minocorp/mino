import type { Signal } from "@preact/signals";

import { Choices } from "@/components/Choices";
import { Icon } from "@/components/Icon";
import { Mark } from "@/components/Mark";
import { ReplyField } from "@/components/ReplyField";
import { LineCounts, StatusMark } from "@/components/Status";
import { answer, begin, clock, markRead, send, sessions } from "@/demo/daemon";
import { type DemoSession, latestChanges, latestReply, openQuestion, runningStep, toneOf } from "@/demo/model";
import { COMPUTERS, MODELS } from "@/demo/script";
import { elapsed, progress } from "@/demo/words";

import css from "./Phone.module.css";
import { Transcript } from "./Transcript";

export function Phone({ shownId }: { shownId: Signal<string | null> }) {
  const session = sessions.value.find(({ id }) => id === shownId.value);

  const show = (id: string | null) => {
    if (id) markRead(id);
    shownId.value = id;
  };

  return (
    <div class={css.phone} role="group" aria-label="Mino on an iPhone">
      <div class={css.screen}>
        <div class={css.island} />
        {session ? (
          <Conversation key={session.id} session={session} onBack={() => show(null)} />
        ) : (
          <Home onShow={show} />
        )}
      </div>
    </div>
  );
}

function Home({ onShow }: { onShow: (id: string) => void }) {
  const waiting = sessions.value.filter((session) => ["question", "unread"].includes(toneOf(session)));
  const working = sessions.value.filter((session) => toneOf(session) === "working");
  const earlier = sessions.value.filter((session) => toneOf(session) === "calm");

  return (
    <div class={css.page}>
      <div class={css.toolbar}>
        <span class={css.logo}>
          <Mark tone="calm" />
        </span>
        <span class={css.tools}>
          <Icon name="search" size={15} />
          <Icon name="laptop" size={15} />
        </span>
      </div>
      <div class={css.list}>
        {waiting.map((session) => (
          <Card key={session.id} session={session} onShow={onShow} />
        ))}
        {working.length > 0 && <p class={css.group}>Working</p>}
        {working.map((session) => (
          <button key={session.id} type="button" class={css.line} onClick={() => onShow(session.id)}>
            <StatusMark tone="working" />
            <span class={css.name}>{session.title}</span>
            <span class={css.time}>{elapsed(clock.value - session.workingSince)}</span>
            <span class={css.activity}>{progress(runningStep(session))}</span>
          </button>
        ))}
        {earlier.length > 0 && <p class={css.group}>Earlier</p>}
        {earlier.map((session) => (
          <button key={session.id} type="button" class={css.line} onClick={() => onShow(session.id)}>
            <span class={css.name}>{session.title}</span>
            <span class={css.time}>{session.age}</span>
          </button>
        ))}
      </div>
      <div class={css.dock}>
        <ReplyField
          placeholder="Ask anything…"
          onSend={(text) => onShow(begin({ ...MODELS[0], computer: COMPUTERS[0].name }, text))}
        />
      </div>
    </div>
  );
}

function Card({ session, onShow }: { session: DemoSession; onShow: (id: string) => void }) {
  const files = latestChanges(session);
  return (
    <button type="button" class={css.card} onClick={() => onShow(session.id)}>
      <span class={css.caption}>
        <StatusMark tone={toneOf(session)} />
        <span class={css.name}>{session.title}</span>
        <span>{session.age}</span>
      </span>
      <span class={css.preview}>{openQuestion(session)?.text ?? latestReply(session)}</span>
      {files.length > 0 && <LineCounts files={files} />}
    </button>
  );
}

function Conversation({ session, onBack }: { session: DemoSession; onBack: () => void }) {
  const question = openQuestion(session);
  return (
    <div class={css.page} data-kind="session">
      <div class={css.toolbar}>
        <button type="button" class={css.back} aria-label="Back to all sessions" onClick={onBack}>
          <Icon name="left" />
        </button>
        <span class={css.heading}>
          <strong>{session.title}</strong>
          {session.computer}
        </span>
        <span class={css.back} aria-hidden="true">
          <Icon name="more" />
        </span>
      </div>
      <Transcript session={session} />
      <div class={css.dock}>
        {question ? (
          <Choices question={question} onAnswer={(text) => answer(session.id, text)} />
        ) : (
          <ReplyField placeholder="Reply…" onSend={(text) => send(session.id, text)} />
        )}
      </div>
    </div>
  );
}
