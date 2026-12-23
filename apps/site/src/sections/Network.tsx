import { useSignal } from "@preact/signals";
import { useEffect, useRef } from "preact/hooks";

import { Icon } from "@/components/Icon";
import { StatusMark } from "@/components/Status";
import { sessions } from "@/demo/daemon";
import { toneOf } from "@/demo/model";
import { COMPUTERS } from "@/demo/script";

import css from "./Network.module.css";

const ROW = 100;
const HEIGHT = ROW * COMPUTERS.length;

export function Network() {
  const serving = useSignal<readonly string[]>(["Studio", "devbox"]);
  const wires = useRef<SVGSVGElement>(null);
  const width = useSignal(200);
  const isServing = (name: string) => serving.value.includes(name);
  const reached = sessions.value.filter(({ computer }) => isServing(computer));

  const toggle = (name: string) => {
    serving.value = isServing(name) ? serving.value.filter((other) => other !== name) : [...serving.value, name];
  };

  useEffect(() => {
    const watcher = new ResizeObserver(([entry]) => {
      width.value = Math.max(1, Math.round(entry!.contentRect.width));
    });
    watcher.observe(wires.current!);
    return () => watcher.disconnect();
  }, []);

  return (
    <div class={css.network}>
      <div class={css.phone}>
        <Icon name="phone" size={22} />
        <strong>Your iPhone</strong>
        <span class={css.count}>
          {reached.length === 0 ? "No computer to reach" : `Sees ${reached.length} of ${sessions.value.length} sessions`}
        </span>
      </div>
      <svg ref={wires} class={css.wires} viewBox={`0 0 ${width.value} ${HEIGHT}`} aria-hidden="true">
        {COMPUTERS.map(({ name }, index) => {
          const y = ROW * (index + 0.5);
          const end = width.value;
          const wire = `M${end} ${y}C${end * 0.4} ${y} ${end * 0.6} ${HEIGHT / 2} 0 ${HEIGHT / 2}`;
          const isAsking = sessions.value.some((session) => session.computer === name && toneOf(session) === "question");
          return (
            <g key={name} data-on={isServing(name)} data-asking={isAsking}>
              <path class={css.wire} d={wire} />
              <path class={css.packet} d={wire} pathLength="100" style={{ animationDelay: `${index * -0.9}s` }} />
            </g>
          );
        })}
      </svg>
      <ul class={css.computers}>
        {COMPUTERS.map(({ name, os, address }) => (
          <li key={name} data-on={isServing(name)}>
            <Icon name="laptop" size={22} />
            <div class={css.about}>
              <strong>{name}</strong>
              <span>
                {os}, {isServing(name) ? address : "this computer only"}
              </span>
            </div>
            <span class={css.marks}>
              {sessions.value
                .filter(({ computer }) => computer === name)
                .map((session) => (
                  <StatusMark key={session.id} tone={toneOf(session)} />
                ))}
            </span>
            <button
              type="button"
              role="switch"
              class={css.switch}
              aria-checked={isServing(name)}
              aria-label={`Remote access to ${name}`}
              onClick={() => toggle(name)}
            />
          </li>
        ))}
      </ul>
      <div class={css.stranger}>
        <Icon name="phone" size={22} />
        <strong>Someone else’s phone</strong>
        <code>sam@example.com is not an owner of this machine</code>
      </div>
    </div>
  );
}
