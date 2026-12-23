import { useSignalEffect } from "@preact/signals";
import { useEffect, useRef } from "preact/hooks";

import { AgentMark } from "@/components/AgentMark";
import { current, sessions } from "@/demo/daemon";
import { type DemoSession, toneOf } from "@/demo/model";
import { MARK_BOX, MARK_DOT, MARK_PATH } from "@/lib/mark";

import { advance, type Body, type Bounds, createBody, type Mode, setMode, settle } from "./physics";
import css from "./Track.module.css";

const GLYPH = 34;
const CARD_EDGE = 1012;
const FLOOR = 801;

export function Track() {
  const svg = useRef<SVGSVGElement>(null);
  const nodes = useRef(new Map<string, SVGGElement>());
  const bodies = useRef(new Map<string, Body>());
  const isStill = useRef(true);

  const bodyOf = (session: DemoSession, index: number): Body => {
    const known = bodies.current.get(session.id);
    if (known) return known;
    const body = createBody(session.id, index, modeOf(session));
    bodies.current.set(session.id, body);
    return body;
  };

  useSignalEffect(() => {
    sessions.value.forEach((session, index) => {
      const body = bodyOf(session, index);
      setMode(body, modeOf(session));
      if (isStill.current) settle(body, index);
      const node = nodes.current.get(session.id);
      if (node) paint(node, body);
    });
  });

  useEffect(() => {
    const root = svg.current!;
    const calm = matchMedia("(prefers-reduced-motion: reduce)");
    let frame = 0;
    let last = 0;
    let isSeen = false;

    const draw = (now: number) => {
      const seconds = Math.min(0.05, (now - last) / 1000);
      last = now;
      const all = [...bodies.current.values()];
      advance(all, seconds, boundsOf(root));
      for (const body of all) {
        const node = nodes.current.get(body.id);
        if (node) paint(node, body);
      }
      frame = requestAnimationFrame(draw);
    };
    const update = () => {
      cancelAnimationFrame(frame);
      isStill.current = calm.matches;
      last = performance.now();
      if (isSeen && !calm.matches) frame = requestAnimationFrame(draw);
    };
    const watcher = new IntersectionObserver(([entry]) => {
      isSeen = entry!.isIntersecting;
      update();
    });

    watcher.observe(root);
    calm.addEventListener("change", update);
    return () => {
      cancelAnimationFrame(frame);
      watcher.disconnect();
      calm.removeEventListener("change", update);
    };
  }, []);

  const grab = (id: string, event: PointerEvent) => {
    const body = bodies.current.get(id);
    if (!body || isStill.current || event.button !== 0) return;
    const node = event.currentTarget as SVGGElement;
    node.setPointerCapture(event.pointerId);
    node.dataset.held = "true";
    const start = pointIn(svg.current!, event);
    const offset = { x: body.x - start.x, y: body.y - start.y };
    const drag = (moved: PointerEvent) => {
      const at = pointIn(svg.current!, moved);
      body.hand = { x: at.x + offset.x, y: at.y + offset.y };
    };
    const release = () => {
      body.hand = null;
      delete node.dataset.held;
      node.removeEventListener("pointermove", drag);
      node.removeEventListener("pointerup", release);
      node.removeEventListener("pointercancel", release);
    };
    drag(event);
    node.addEventListener("pointermove", drag);
    node.addEventListener("pointerup", release);
    node.addEventListener("pointercancel", release);
  };

  const isCalm = sessions.value.every((session) => toneOf(session) === "calm");
  return (
    <svg ref={svg} class={css.track} viewBox={MARK_BOX} aria-hidden="true">
      <path d={MARK_PATH} />
      <circle class={css.rest} data-shown={isCalm} cx={MARK_DOT.x} cy={MARK_DOT.y} r={MARK_DOT.r} />
      {sessions.value.map((session, index) => (
        <g
          key={session.id}
          ref={(node) => {
            if (!node) {
              nodes.current.delete(session.id);
              return;
            }
            nodes.current.set(session.id, node);
            paint(node, bodyOf(session, index));
          }}
          class={css.ball}
          data-mode={modeOf(session)}
          data-tone={toneOf(session)}
          transform={place(bodyOf(session, index))}
          onPointerDown={(event) => grab(session.id, event)}
        >
          <title>{session.title}</title>
          <circle class={css.halo} r="1" />
          <circle class={css.body} r="1" />
          <g class={css.glyph}>
            <g transform={`scale(${1 / GLYPH}) translate(${-GLYPH / 2} ${-GLYPH / 2})`}>
              <AgentMark agent={session.agent} size={GLYPH} />
            </g>
          </g>
        </g>
      ))}
    </svg>
  );
}

function modeOf(session: DemoSession): Mode {
  const sessionTone = toneOf(session);
  if (sessionTone === "working") return "run";
  if (sessionTone === "calm") return "gone";
  return current.value?.id === session.id ? "home" : "wait";
}

function place({ x, y, r }: Body): string {
  return `translate(${x.toFixed(2)} ${y.toFixed(2)}) scale(${Math.max(r, 0).toFixed(3)})`;
}

function paint(node: SVGGElement, body: Body) {
  node.setAttribute("transform", place(body));
  const turn = body.mode === "home" ? 0 : (body.angle * 180) / Math.PI;
  node.lastElementChild?.setAttribute("transform", `rotate(${turn.toFixed(1)})`);
}

function pointIn(svg: SVGSVGElement, event: PointerEvent): DOMPoint {
  return new DOMPoint(event.clientX, event.clientY).matrixTransform(svg.getScreenCTM()!.inverse());
}

function boundsOf(svg: SVGSVGElement): Bounds {
  const toUnits = svg.getScreenCTM()!.inverse();
  const box = svg.closest("section")!.getBoundingClientRect();
  const from = new DOMPoint(0, box.top).matrixTransform(toUnits);
  const to = new DOMPoint(document.documentElement.clientWidth, box.bottom).matrixTransform(toUnits);
  return { left: from.x, right: Math.min(to.x, CARD_EDGE), top: from.y, floor: FLOOR };
}
