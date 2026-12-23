import type { Tone } from "@/demo/model";
import { MARK_BOX, MARK_DOT, MARK_PATH } from "@/lib/mark";

import css from "./Mark.module.css";

const { x: cx, y: cy, r } = MARK_DOT;

export function Mark({ tone }: { tone: Tone }) {
  return (
    <svg class={css.mark} data-tone={tone} viewBox={MARK_BOX} aria-hidden="true">
      <path d={MARK_PATH} />
      <DotShape />
    </svg>
  );
}

export function Dot({ tone }: { tone: Tone }) {
  return (
    <svg class={css.mark} data-tone={tone} viewBox={`${cx - r} ${cy - r} ${r * 2} ${r * 2}`} aria-hidden="true">
      <DotShape />
    </svg>
  );
}

function DotShape() {
  return (
    <>
      <circle class={css.halo} cx={cx} cy={cy} r={r} />
      <circle class={css.dot} cx={cx} cy={cy} r={r} />
      <g class={css.spinner}>
        <circle class={css.track} cx={cx} cy={cy} r="45" />
        <circle class={css.arc} cx={cx} cy={cy} r="45" pathLength="100" stroke-dasharray="27 73" />
      </g>
    </>
  );
}
