import { formatReviewPacket, type InlineReviewComment } from "@mino/state";
import { useSignal } from "@preact/signals";

import { Icon } from "@/components/Icon";
import { Live } from "@/components/Live";
import { LineCounts, StatusMark } from "@/components/Status";
import { Typed } from "@/components/Typed";
import { sendReview, sessions } from "@/demo/daemon";
import { latestReply } from "@/demo/model";
import {
  comment,
  countRows,
  type DiffRow,
  FIRST_ROWS,
  isSampleComment,
  REVIEW_FILE,
  REVIEWED_ROWS,
  SAMPLE_COMMENT,
} from "@/demo/review";

import { CodeText } from "./CodeText";
import css from "./Review.module.css";

const SESSION = "totals";

type Stage = "writing" | "sent" | "fixed";

export function Review() {
  const comments = useSignal<InlineReviewComment[]>([SAMPLE_COMMENT]);
  const openRow = useSignal<string | null>(null);
  const isSent = useSignal(false);

  const session = sessions.value.find(({ id }) => id === SESSION);
  if (!session) return null;

  const stage: Stage = !isSent.value ? "writing" : session.status === "working" ? "sent" : "fixed";
  const rows = stage === "fixed" && comments.value.some(isSampleComment) ? REVIEWED_ROWS : FIRST_ROWS;

  const save = (row: DiffRow, text: string) => {
    const saved = comment(row.line, row.sign === "-" ? "old" : "new", text);
    comments.value = [...comments.value.filter(({ id }) => id !== saved.id), saved];
    openRow.value = null;
  };

  const submit = () => {
    openRow.value = null;
    isSent.value = true;
    sendReview(SESSION, comments.value);
  };

  const startOver = () => {
    comments.value = [SAMPLE_COMMENT];
    isSent.value = false;
  };

  return (
    <div class={css.review}>
      <div class={css.panel}>
        <div class={css.file}>
          <span class={css.path}>{REVIEW_FILE}</span>
          <LineCounts files={[{ added: countRows(rows, "+"), removed: countRows(rows, "-") }]} />
        </div>
        <div class={css.scroller}>
          <div class={css.rows}>
            {rows.map((row) => (
              <Row
                key={`${row.sign}${row.text}${row.line}`}
                row={row}
                comments={stage === "fixed" ? [] : comments.value}
                isOpen={openRow.value === keyOf(row)}
                isFresh={stage === "fixed" && !FIRST_ROWS.some((first) => first.sign === row.sign && first.text === row.text)}
                isLocked={stage !== "writing"}
                onOpen={() => {
                  openRow.value = keyOf(row);
                }}
                onCancel={() => {
                  openRow.value = null;
                }}
                onSave={(text) => save(row, text)}
                onRemove={(id) => {
                  comments.value = comments.value.filter((candidate) => candidate.id !== id);
                }}
              />
            ))}
          </div>
        </div>
        <div class={css.foot} aria-live="polite">
          {stage === "writing" && (
            <>
              <span>{comments.value.length === 1 ? "1 comment" : `${comments.value.length} comments`}</span>
              <button type="button" class="button small" disabled={comments.value.length === 0} onClick={submit}>
                Send Review
              </button>
            </>
          )}
          {stage === "sent" && <Live session={session} />}
          {stage === "fixed" && (
            <>
              <span class={css.reply}>{latestReply(session)}</span>
              <button type="button" class="button small quiet" onClick={startOver}>
                Try again
              </button>
            </>
          )}
        </div>
      </div>
      <div class={css.packet}>
        <p>{stage === "writing" ? "The agent will get this message" : "The agent got this message"}</p>
        <pre>{formatReviewPacket(comments.value) || "Nothing yet. Pick a line."}</pre>
      </div>
    </div>
  );
}

function keyOf(row: DiffRow): string {
  return `${row.sign === "-" ? "old" : "new"}-${row.line}`;
}

function Row({
  row,
  comments,
  isOpen,
  isFresh,
  isLocked,
  onOpen,
  onCancel,
  onSave,
  onRemove,
}: {
  row: DiffRow;
  comments: InlineReviewComment[];
  isOpen: boolean;
  isFresh: boolean;
  isLocked: boolean;
  onOpen: () => void;
  onCancel: () => void;
  onSave: (text: string) => void;
  onRemove: (id: string) => void;
}) {
  const written = comments.find(({ id }) => id === keyOf(row));
  return (
    <>
      <button
        type="button"
        class={css.row}
        data-sign={row.sign}
        data-fresh={isFresh}
        disabled={isLocked}
        aria-label={`Comment on line ${row.line}: ${row.text.trim()}`}
        onClick={onOpen}
      >
        <span class={css.number}>
          <span>{row.line}</span>
          <Icon name="plus" size={12} />
        </span>
        <CodeText text={row.text} />
      </button>
      {written && !isOpen && (
        <div class={css.comment}>
          <span>{isSampleComment(written) && !isLocked ? <Typed text={written.text} /> : written.text}</span>
          {isLocked ? (
            <StatusMark tone="working" />
          ) : (
            <button type="button" aria-label="Remove comment" onClick={() => onRemove(written.id)}>
              <Icon name="close" size={13} />
            </button>
          )}
        </div>
      )}
      {isOpen && <CommentBox line={row.line} text={written?.text ?? ""} onSave={onSave} onCancel={onCancel} />}
    </>
  );
}

function CommentBox({
  line,
  text,
  onSave,
  onCancel,
}: {
  line: number;
  text: string;
  onSave: (text: string) => void;
  onCancel: () => void;
}) {
  const draft = useSignal(text);
  return (
    <form
      class={css.box}
      onSubmit={(event) => {
        event.preventDefault();
        if (draft.value.trim()) onSave(draft.value.trim());
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape") onCancel();
      }}
    >
      <input
        ref={(input) => input?.focus({ preventScroll: true })}
        value={draft}
        maxLength={160}
        autocomplete="off"
        placeholder={`Comment on line ${line}…`}
        aria-label={`Comment on line ${line}`}
        onInput={(event) => {
          draft.value = event.currentTarget.value;
        }}
      />
      <button type="button" class="button small quiet" onClick={onCancel}>
        Cancel
      </button>
      <button type="submit" class="button small" disabled={!draft.value.trim()}>
        Add
      </button>
    </form>
  );
}
