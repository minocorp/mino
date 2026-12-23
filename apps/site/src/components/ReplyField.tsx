import { useSignal } from "@preact/signals";
import type { TargetedSubmitEvent } from "preact";

import { Icon } from "./Icon";
import css from "./ReplyField.module.css";

export function ReplyField({ placeholder, onSend }: { placeholder: string; onSend: (text: string) => void }) {
  const text = useSignal("");

  const submit = (event: TargetedSubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    const written = text.value.trim();
    if (!written) return;
    text.value = "";
    onSend(written);
  };

  return (
    <form class={css.field} onSubmit={submit}>
      <input
        value={text}
        placeholder={placeholder}
        aria-label={placeholder}
        autocomplete="off"
        maxLength={160}
        onInput={(event) => {
          text.value = event.currentTarget.value;
        }}
      />
      <button type="submit" aria-label="Send" disabled={!text.value.trim()}>
        <Icon name="up" />
      </button>
    </form>
  );
}
