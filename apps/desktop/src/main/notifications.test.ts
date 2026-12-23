import { expect, test } from "bun:test";
import type { Session } from "@mino/proto";

import { describeNotification, isNotificationStale, reasonToNotify } from "./notifications";

const session = (fields: Partial<Session>) => ({ id: "s", title: "Fix login", status: "idle", ...fields }) as Session;
const reply = (text: string) =>
  session({ latest: { kind: "reply", text, changes: { files: 0, added: 0, removed: 0 } } });

test("a notification says what the agent asked, answered, or failed on", () => {
  const questions = [{ text: "Which database?", options: [], is_multiple: false }];
  const asking = session({ latest: { kind: "question", entry: 1, questions } });
  expect(describeNotification({ host: "local", session: asking, reason: "question" })).toEqual({
    title: "Question · Fix login",
    body: "Which database?",
  });
  const failed = session({ latest: { kind: "failure", message: "rate limited" } });
  expect(describeNotification({ host: "local", session: failed, reason: "failed" }).body).toBe("rate limited");
  const finished = reply("## Done\n\n- Fixed `login()` in **auth.ts**, see [the docs](https://example.com)");
  expect(describeNotification({ host: "local", session: finished, reason: "finished" }).body).toBe(
    "Done Fixed login() in auth.ts, see the docs",
  );
});

test("a notification without details still says what happened", () => {
  expect(describeNotification({ host: "local", session: session({}), reason: "question" }).body).toBe(
    "Waiting for your answer",
  );
});

test("a long reply is cut", () => {
  const { body } = describeNotification({ host: "local", session: reply("word ".repeat(200)), reason: "finished" });
  expect(body.length).toBeLessThanOrEqual(180);
  expect(body.endsWith("…")).toBe(true);
});

test("a turn that was stopped does not notify", () => {
  const working = session({ status: "working" });
  expect(reasonToNotify(working, session({ is_unread: true }))).toBe("finished");
  expect(reasonToNotify(working, session({ is_unread: false }))).toBeNull();
  expect(reasonToNotify(working, session({ status: "question" }))).toBe("question");
  expect(reasonToNotify(session({ status: "question" }), session({ status: "question" }))).toBeNull();
});

test("a notification goes away once it no longer applies", () => {
  expect(isNotificationStale("question", session({ status: "question" }))).toBe(false);
  expect(isNotificationStale("question", session({ status: "working" }))).toBe(true);
  expect(isNotificationStale("finished", session({ is_unread: true }))).toBe(false);
  expect(isNotificationStale("finished", session({ is_unread: false }))).toBe(true);
  expect(isNotificationStale("finished", undefined)).toBe(true);
});
