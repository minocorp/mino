import { clock } from "@/demo/daemon";
import { type DemoSession, runningStep } from "@/demo/model";
import { elapsed, progress } from "@/demo/words";

import css from "./Live.module.css";
import { StatusMark } from "./Status";

export function Live({ session }: { session: DemoSession }) {
  return (
    <div class={css.live}>
      <StatusMark tone="working" />
      <span class={css.step}>{progress(runningStep(session))}</span>
      <span class={css.time}>{elapsed(clock.value - session.workingSince)}</span>
    </div>
  );
}
