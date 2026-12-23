import { type Signal, useSignal } from "@preact/signals";

import { AgentMark } from "@/components/AgentMark";
import { Choices } from "@/components/Choices";
import { Icon } from "@/components/Icon";
import { ReplyField } from "@/components/ReplyField";
import { StatusMark } from "@/components/Status";
import { answer, begin, markRead, send, sessions } from "@/demo/daemon";
import { type DemoSession, openQuestion, type Tone, toneOf } from "@/demo/model";
import { COMPUTERS, MODELS } from "@/demo/script";

import css from "./DesktopWindow.module.css";
import { Transcript } from "./Transcript";

const GROUPS: { title: string; tones: Tone[] }[] = [
  { title: "Needs you", tones: ["question", "unread"] },
  { title: "Working", tones: ["working"] },
  { title: "Sessions", tones: ["calm"] },
];

export function DesktopWindow({ shownId, onClose }: { shownId: Signal<string | null>; onClose: () => void }) {
  const session = sessions.value.find(({ id }) => id === shownId.value);

  const show = (id: string) => {
    shownId.value = id;
    markRead(id);
  };

  return (
    <div class={css.window} role="group" aria-label="Mino on a Mac">
      <div class={css.bar}>
        <button
          type="button"
          class={css.close}
          aria-label="Close the window"
          title="Close the window"
          onClick={onClose}
        >
          <Icon name="close" size={9} />
        </button>
        <span class={css.light} />
        <span class={css.light} />
        <span class={css.crumb}>
          {session ? (
            <>
              <span class={css.project}>{session.project} /</span> {session.title}
            </>
          ) : (
            "New Session"
          )}
        </span>
      </div>
      <div class={css.sidebar}>
        <button
          type="button"
          class={css.row}
          aria-current={!session}
          onClick={() => {
            shownId.value = null;
          }}
        >
          <Icon name="plus" size={15} />
          New Session
        </button>
        {GROUPS.map((group) => (
          <Group key={group.title} {...group} shownId={shownId.value} onShow={show} />
        ))}
      </div>
      <div class={css.content}>
        {session ? <Conversation key={session.id} session={session} /> : <NewSession onBegin={show} />}
      </div>
    </div>
  );
}

function Group({
  title,
  tones,
  shownId,
  onShow,
}: {
  title: string;
  tones: Tone[];
  shownId: string | null;
  onShow: (id: string) => void;
}) {
  const members = sessions.value.filter((session) => tones.includes(toneOf(session)));
  if (members.length === 0) return null;
  return (
    <>
      <p class={css.group}>{title}</p>
      {members.map((session) => (
        <button
          key={session.id}
          type="button"
          class={css.row}
          data-tone={toneOf(session)}
          aria-current={session.id === shownId}
          onClick={() => onShow(session.id)}
        >
          <span class={css.name}>{session.title}</span>
          <span class={css.computer}>{session.computer}</span>
          <span class={css.slot}>
            <StatusMark tone={toneOf(session)} />
          </span>
        </button>
      ))}
    </>
  );
}

function Conversation({ session }: { session: DemoSession }) {
  const question = openQuestion(session);
  return (
    <>
      <Transcript session={session} />
      <div class={css.dock}>
        {question ? (
          <Choices question={question} onAnswer={(text) => answer(session.id, text)} />
        ) : (
          <>
            <ReplyField
              placeholder={session.status === "working" ? "Add something while it works…" : "Reply…"}
              onSend={(text) => send(session.id, text)}
            />
            <p class={css.model}>
              <AgentMark agent={session.agent} />
              {session.model}
            </p>
          </>
        )}
      </div>
    </>
  );
}

function NewSession({ onBegin }: { onBegin: (id: string) => void }) {
  const model = useSignal(0);
  const computer = useSignal(0);
  return (
    <div class={css.start}>
      <div class={css.dock}>
        <ReplyField
          placeholder="Ask anything…"
          onSend={(text) => onBegin(begin({ ...MODELS[model.value], computer: COMPUTERS[computer.value].name }, text))}
        />
        <div class={css.places}>
          <Picker label="Model" chosen={model.value} options={MODELS.map((option) => option.model)} onChoose={(index) => {
            model.value = index;
          }} />
          <Picker label="Computer" chosen={computer.value} options={COMPUTERS.map(({ name }) => name)} onChoose={(index) => {
            computer.value = index;
          }} />
        </div>
      </div>
    </div>
  );
}

function Picker({
  label,
  chosen,
  options,
  onChoose,
}: {
  label: string;
  chosen: number;
  options: string[];
  onChoose: (index: number) => void;
}) {
  return (
    <div class={css.picker} role="group" aria-label={label}>
      {options.map((option, index) => (
        <button key={option} type="button" aria-pressed={index === chosen} onClick={() => onChoose(index)}>
          {option}
        </button>
      ))}
    </div>
  );
}
