import { expect, test } from "bun:test";
import type { TurnOutline } from "@mino/client";

import { buildTranscriptItems, countChangedFiles } from "./items";

const change = (path: string) => ({ path, added: 1, removed: 0 });

const turn = (id: number, fields: Partial<TurnOutline> = {}): TurnOutline => ({
  id,
  startedAtMs: id * 100,
  wokenBy: null,
  rows: [],
  waiting: [],
  running: null,
  question: null,
  ending: { kind: "done", durationMs: 1 },
  showsStopped: false,
  changes: [],
  ...fields,
});

test("offers the whole reply on the last text of a finished turn", () => {
  const rows: TurnOutline["rows"] = [
    { kind: "text", id: 1, text: "first" },
    { kind: "text", id: 2, text: "second" },
  ];
  const [first, last] = buildTranscriptItems([turn(1, { rows })], { isWorking: false });
  expect(first).toMatchObject({ kind: "row", replyText: undefined });
  expect(last).toMatchObject({ kind: "row", replyText: "first\n\nsecond" });

  const [, unfinished] = buildTranscriptItems([turn(1, { rows, ending: null })], { isWorking: true });
  expect(unfinished).toMatchObject({ kind: "row", replyText: undefined });
});

test("shows live progress only on the last turn", () => {
  const items = buildTranscriptItems([turn(1, { changes: [change("a")] }), turn(2, { ending: null })], {
    isWorking: true,
  });
  expect(items.map((item) => item.id)).toEqual(["1:changes", "2:live"]);
  expect(items[1]).toMatchObject({ kind: "live", sinceMs: 200 });
});

test("offers to archive only after the last turn", () => {
  const items = buildTranscriptItems([turn(1, { changes: [change("a")] }), turn(2, { changes: [change("b")] })], {
    isWorking: false,
    offersArchive: true,
  });
  expect(items.map((item) => item.id)).toEqual(["1:changes", "2:changes", "2:archive"]);
});

test("tells what woke the agent before its reply", () => {
  const wokenBy = { title: "Build", status: "done" } as const;
  const rows: TurnOutline["rows"] = [{ kind: "text", id: 1, text: "It passed" }];
  const [woken, reply] = buildTranscriptItems([turn(1, { rows, wokenBy })], { isWorking: false });
  expect(woken).toMatchObject({ kind: "woken", by: wokenBy });
  expect(reply).toMatchObject({ kind: "row", replyText: "It passed" });
});

test("leaves the widest gap after each turn", () => {
  const rows: TurnOutline["rows"] = [
    { kind: "message", message: { id: 1, draft: { text: "hi" } }, opensTurn: true },
    { kind: "steps", id: 2, groups: [] },
    { kind: "text", id: 3, text: "done" },
  ];
  const [message, steps, reply] = buildTranscriptItems([turn(1, { rows })], { isWorking: false });
  expect(steps.gap).toBeLessThan(message.gap);
  expect(message.gap).toBeLessThan(reply.gap);
});

test("counts each file once from the undone turn onwards", () => {
  const turns = [
    turn(1, { changes: [change("a")] }),
    turn(2, { changes: [change("b")] }),
    turn(3, { changes: [change("b"), change("c")] }),
  ];
  expect(countChangedFiles(turns, 2)).toBe(2);
});
