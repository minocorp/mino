import { useComputed, useSignal } from "@preact/signals";
import { useEffect, useLayoutEffect, useRef } from "preact/hooks";

import { AgentMark } from "@/components/AgentMark";
import { Live } from "@/components/Live";
import { Dot } from "@/components/Mark";
import { StatusMark } from "@/components/Status";
import { bringQuestion, current, keepBusy, sessions, workingCount } from "@/demo/daemon";
import { type DemoSession, openQuestion, toneOf } from "@/demo/model";

import { DesktopWindow } from "./DesktopWindow";
import { Phone } from "./Phone";
import css from "./Story.module.css";

const STEPS = [
  {
    title: "Give every job its own agent.",
    text: "Start as many sessions as you like, with Claude Code, Codex or Antigravity. They all work at the same time.",
  },
  {
    title: "Close the window. They keep going.",
    text: "Agents run in the background on your computer, not inside the app.",
  },
  {
    title: "Answer from your phone.",
    text: "When an agent has a question, it waits for you on your iPhone. Pick an answer and it gets back to work.",
  },
  {
    title: "Pick up where you left off.",
    text: "The desktop and the iPhone show the same sessions. What you do on one is already on the other.",
  },
];

const START = 0;
const AWAY = 1;
const PHONE = 2;
const PHONE_SIZE = { width: 290, height: 620 };

export function Story() {
  const root = useRef<HTMLElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const step = useSignal(START);
  const windowId = useSignal<string | null>("sign-in");
  const phoneId = useSignal<string | null>(null);
  const isNight = useComputed(() => step.value === AWAY || step.value === PHONE);

  const enter = (next: number) => {
    if (next === step.value) return;
    if (next === AWAY) keepBusy();
    if (next === PHONE) phoneId.value = bringQuestion();
    if (next > PHONE) windowId.value = current.value?.id ?? "sign-in";
    step.value = next;
  };

  const goTo = (next: number) => {
    const { top, height } = root.current!.getBoundingClientRect();
    const run = height - innerHeight;
    scrollTo({ top: scrollY + top + (run * (next + 0.5)) / STEPS.length });
  };

  useEffect(() => {
    const read = () => {
      const { top, height } = root.current!.getBoundingClientRect();
      const progress = -top / (height - innerHeight);
      enter(Math.min(STEPS.length - 1, Math.max(START, Math.floor(progress * STEPS.length))));
    };
    const fit = new ResizeObserver(([entry]) => {
      const { width, height } = entry!.contentRect;
      const scale = Math.min(1, height / PHONE_SIZE.height, width / PHONE_SIZE.width);
      stage.current!.style.setProperty("--fit", scale.toFixed(3));
    });
    read();
    fit.observe(stage.current!);
    addEventListener("scroll", read, { passive: true });
    addEventListener("resize", read);
    return () => {
      fit.disconnect();
      removeEventListener("scroll", read);
      removeEventListener("resize", read);
    };
  }, []);

  useLayoutEffect(() => {
    dispatchEvent(new Event("nightchange"));
  }, [isNight.value]);

  return (
    <section ref={root} class={`${css.story} ${isNight.value ? "night" : ""}`} data-ground data-step={step.value}>
      <div class={css.pinned}>
        <div class={css.words}>
          {STEPS.map(({ title, text }, index) => (
            <div key={title} class={css.word} data-shown={index === step.value} data-passed={index < step.value}>
              <h2>{title}</h2>
              <p class="lead">{text}</p>
            </div>
          ))}
        </div>
        <div ref={stage} class={css.stage}>
          <div class={`${css.layer} day`} data-kind="window" inert={isNight.value}>
            <DesktopWindow shownId={windowId} onClose={() => goTo(AWAY)} />
          </div>
          <div class={css.layer} data-kind="phone" inert={step.value !== PHONE}>
            <div class={css.device}>
              <Phone shownId={phoneId} />
            </div>
          </div>
          <div class={css.away} inert={step.value !== AWAY}>
            <div class={css.dot}>
              <Dot tone={dotTone(step.value)} />
            </div>
            <Still />
          </div>
        </div>
      </div>
    </section>
  );
}

function dotTone(step: number) {
  if (step === PHONE) return "question";
  return workingCount.value > 0 ? "working" : "calm";
}

function Still() {
  const busy = sessions.value.filter((session) => toneOf(session) !== "calm").slice(0, 4);
  return (
    <ul class={css.still}>
      {busy.map((session) => (
        <li key={session.id}>
          <AgentMark agent={session.agent} size={15} />
          <span class={css.title}>{session.title}</span>
          <Doing session={session} />
        </li>
      ))}
    </ul>
  );
}

function Doing({ session }: { session: DemoSession }) {
  if (session.status === "working") return <Live session={session} />;
  return (
    <span class={css.waiting}>
      <StatusMark tone={toneOf(session)} />
      {openQuestion(session) ? "Has a question" : "Finished"}
    </span>
  );
}
