import type { Question } from "@mino/proto";

import css from "./Choices.module.css";
import { ReplyField } from "./ReplyField";

export function Choices({ question, onAnswer }: { question: Question; onAnswer: (text: string) => void }) {
  return (
    <div class={css.choices}>
      <p class={css.question}>{question.text}</p>
      {question.options.map(({ label, description }, index) => (
        <button key={label} type="button" class={css.option} onClick={() => onAnswer(label)}>
          <span class={css.number}>{index + 1}</span>
          <span>
            {label}
            <span class={css.description}>{description}</span>
          </span>
        </button>
      ))}
      <div class={css.other}>
        <ReplyField placeholder="Or write another answer…" onSend={onAnswer} />
      </div>
    </div>
  );
}
