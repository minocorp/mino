import { afterEach, beforeEach, expect, jest, test } from "bun:test";

import { answer, begin, bringQuestion, current, keepBusy, markRead, restart, send, sendReview, sessions, stop, tone } from "./daemon";
import { latestChanges, latestReply, openQuestion, toneOf } from "./model";
import { comment, countRows, FIRST_ROWS, REVIEWED_ROWS, SAMPLE_COMMENT } from "./review";

const session = (id: string) => {
  const found = sessions.value.find((candidate) => candidate.id === id);
  if (!found) throw new Error(id);
  return found;
};

beforeEach(() => {
  jest.useFakeTimers();
  restart();
});

afterEach(() => {
  stop();
  jest.useRealTimers();
});

const waitForQuestion = () => jest.advanceTimersByTime(4_000);

test("the page opens with agents working, then one asks", () => {
  expect(tone.value).toBe("working");
  waitForQuestion();
  expect(current.value?.id).toBe("sign-in");
  expect(tone.value).toBe("question");
});

test("initial sessions include Claude Code, Codex, and Antigravity", () => {
  expect(new Set(sessions.value.map(({ agent }) => agent))).toEqual(new Set(["claude", "codex", "antigravity"]));
});

test("an answer sends the agent back to work until it finishes unread", () => {
  waitForQuestion();
  answer("sign-in", "30 days");
  expect(tone.value).toBe("working");
  jest.advanceTimersByTime(9_000);
  expect(tone.value).toBe("unread");
  expect(latestReply(session("sign-in"))).toContain("30 days");
  expect(latestChanges(session("sign-in"))).toHaveLength(2);
});

test("a second answer to the same question is ignored", () => {
  waitForQuestion();
  answer("sign-in", "30 days");
  const before = sessions.value;
  answer("sign-in", "Until the browser closes");
  expect(sessions.value).toBe(before);
});

test("a finished session stays in front until it is read, then the next question comes", () => {
  waitForQuestion();
  answer("sign-in", "30 days");
  jest.advanceTimersByTime(14_000);
  expect(openQuestion(session("images"))).toBeDefined();
  expect(current.value?.id).toBe("sign-in");
  markRead("sign-in");
  expect(current.value?.id).toBe("images");
});

test("the dot goes calm once everything is answered and read", () => {
  waitForQuestion();
  answer("sign-in", "30 days");
  jest.advanceTimersByTime(14_000);
  answer("images", "All at once, now");
  jest.advanceTimersByTime(60_000);
  for (const { id } of sessions.value) markRead(id);
  expect(sessions.value.map(toneOf)).toEqual(["calm", "calm", "calm", "calm"]);
  expect(tone.value).toBe("calm");
});

test("the phone always gets a question, whatever was answered before", () => {
  expect(bringQuestion()).toBe("sign-in");
  answer("sign-in", "30 days");
  expect(bringQuestion()).toBe("images");
  answer("images", "All at once, now");
  const id = bringQuestion();
  expect(openQuestion(session(id))).toBeDefined();
});

test("the story starts over only when nothing is working", () => {
  const before = sessions.value;
  keepBusy();
  expect(sessions.value).toBe(before);
  jest.advanceTimersByTime(4_000);
  answer("sign-in", "30 days");
  jest.advanceTimersByTime(14_000);
  answer("images", "All at once, now");
  jest.advanceTimersByTime(90_000);
  expect(sessions.value.some(({ status }) => status === "working")).toBe(false);
  keepBusy();
  expect(sessions.value.filter(({ status }) => status === "working")).toHaveLength(3);
});

test("a message to a working session ends the running step", () => {
  send("slow-query", "Check the index too");
  const steps = session("slow-query").entries.filter((entry) => entry.kind === "step");
  expect(steps.every(({ status }) => status === "done")).toBe(true);
});

test("a new session starts at the top of the list and works", () => {
  const id = begin({ agent: "codex", model: "GPT-6.2 Sol", computer: "tower" }, "Fix the footer");
  expect(sessions.value[0]?.id).toBe(id);
  expect(current.value?.id).toBe(id);
  expect(tone.value).toBe("working");
});

test("the review session reports the counts its diff shows", () => {
  const counts = (rows: typeof FIRST_ROWS) => ({ added: countRows(rows, "+"), removed: countRows(rows, "-") });
  expect(latestChanges(session("totals"))[0]).toMatchObject(counts(FIRST_ROWS));
  sendReview("totals", [SAMPLE_COMMENT]);
  jest.advanceTimersByTime(10_000);
  expect(latestChanges(session("totals"))[0]).toMatchObject(counts(REVIEWED_ROWS));
});

test("the sample comment sits on the line that rounds the tax", () => {
  const row = FIRST_ROWS.find(({ line, sign }) => line === SAMPLE_COMMENT.line && sign === "+");
  expect(row?.text).toContain("Math.round");
});

test("comments the script cannot work on are said to be left alone", () => {
  sendReview("totals", [SAMPLE_COMMENT, comment(11, "new", "Name this total")]);
  jest.advanceTimersByTime(10_000);
  expect(latestReply(session("totals"))).toContain("your own comments");
});
