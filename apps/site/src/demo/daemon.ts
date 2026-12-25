import { formatReviewPacket, type InlineReviewComment } from "@mino/state";
import { computed, signal } from "@preact/signals";

import { type Beat, type DemoSession, mostUrgent, openQuestion, toneOf } from "./model";
import { isSampleComment } from "./review";
import { afterAnswer, afterMessage, afterReview, firstSessions, IMAGES_ASK, SIGN_IN_ASK, SLOW_QUERY_REST } from "./script";

const FIRST_FOLLOWED = "sign-in";
const REVIEWED = "totals";
const ASKS = { "sign-in": SIGN_IN_ASK, images: IMAGES_ASK };
const AGENT_NAMES = { claude: "Claude Code", codex: "Codex", antigravity: "Antigravity" };

export const sessions = signal<DemoSession[]>(firstSessions());
export const clock = signal(0);

const followed = signal(FIRST_FOLLOWED);
const timers = new Map<string, ReturnType<typeof setTimeout>>();
let ticking: ReturnType<typeof setInterval> | undefined;
let startedCount = 0;

export const current = computed(() => {
  const session = sessions.value.find(({ id }) => id === followed.value);
  return session && toneOf(session) !== "calm" ? session : mostUrgent(sessions.value);
});

export const tone = computed(() => (current.value ? toneOf(current.value) : "calm"));

export const workingCount = computed(() => sessions.value.filter(({ status }) => status === "working").length);

export function start() {
  if (ticking !== undefined) return;
  ticking = setInterval(() => {
    clock.value += 1;
  }, 1000);
  resume(FIRST_FOLLOWED, 3.6, SIGN_IN_ASK);
  resume("slow-query", 26, SLOW_QUERY_REST);
}

export function stop() {
  for (const timer of timers.values()) clearTimeout(timer);
  timers.clear();
  clearInterval(ticking);
  ticking = undefined;
}

export function restart() {
  stop();
  clock.value = 0;
  const reviewed = find(REVIEWED);
  sessions.value = firstSessions().map((session) => (session.id === REVIEWED ? reviewed : session));
  followed.value = FIRST_FOLLOWED;
  start();
}

export function keepBusy() {
  if (workingCount.value === 0) restart();
}

export function bringQuestion(): string {
  const asking = sessions.value.find((session) => openQuestion(session));
  if (asking) return asking.id;
  const next = Object.entries(ASKS).find(([id]) => {
    const { status, entries } = find(id);
    return status === "working" && !entries.some(({ kind }) => kind === "question");
  });
  if (!next) restart();
  const [id, beats] = next ?? [FIRST_FOLLOWED, SIGN_IN_ASK];
  clearTimeout(timers.get(id));
  change(id, { entries: settled(find(id)) });
  followed.value = id;
  play(id, beats);
  return id;
}

export function answer(id: string, text: string) {
  const session = find(id);
  if (!openQuestion(session)) return;
  const entries = session.entries.map((entry) =>
    entry.kind === "question" && entry.answer === undefined ? { ...entry, answer: text } : entry,
  );
  followed.value = id;
  work(id, entries, afterAnswer(id, text));
}

export function send(id: string, text: string) {
  followed.value = id;
  work(id, [...settled(find(id)), { kind: "message", text }], afterMessage(AGENT_NAMES[find(id).agent]));
}

export function sendReview(id: string, comments: InlineReviewComment[]) {
  const text = formatReviewPacket(comments);
  const isAnswered = comments.some(isSampleComment);
  followed.value = id;
  const beats = isAnswered ? afterReview(comments.length > 1) : afterMessage(AGENT_NAMES[find(id).agent]);
  work(id, [...settled(find(id)), { kind: "message", text }], beats);
}

export function begin(choice: Pick<DemoSession, "agent" | "model" | "computer">, text: string): string {
  startedCount += 1;
  const id = `started-${startedCount}`;
  const title = text.length > 40 ? `${text.slice(0, 39).trimEnd()}…` : text;
  const session: DemoSession = {
    ...choice,
    id,
    title,
    project: "shop",
    status: "idle",
    isUnread: false,
    age: "now",
    workingSince: 0,
    entries: [],
  };
  sessions.value = [session, ...sessions.value];
  send(id, text);
  return id;
}

export function markRead(id: string) {
  const session = find(id);
  if (toneOf(session) === "unread") change(id, { isUnread: false });
}

function find(id: string): DemoSession {
  const session = sessions.value.find((candidate) => candidate.id === id);
  if (!session) throw new Error(`no session ${id}`);
  return session;
}

function change(id: string, next: Partial<DemoSession>) {
  sessions.value = sessions.value.map((session) => (session.id === id ? { ...session, ...next } : session));
}

function later(id: string, seconds: number, run: () => void) {
  clearTimeout(timers.get(id));
  timers.set(id, setTimeout(run, seconds * 1000));
}

function settled(session: DemoSession): DemoSession["entries"] {
  return session.entries.map((entry) =>
    entry.kind === "step" && entry.status === "running" ? { ...entry, status: "done" } : entry,
  );
}

function work(id: string, entries: DemoSession["entries"], beats: Beat[]) {
  change(id, { entries, status: "working", isUnread: false, workingSince: clock.value });
  later(id, 1.2, () => play(id, beats));
}

function resume(id: string, seconds: number, beats: Beat[]) {
  later(id, seconds, () => {
    change(id, { entries: settled(find(id)) });
    play(id, beats);
  });
}

function play(id: string, [beat, ...rest]: Beat[]) {
  if (!beat) return;
  const { entries } = find(id);
  switch (beat.kind) {
    case "step":
      change(id, { entries: [...entries, { kind: "step", ...beat.step, status: "running" }] });
      resume(id, beat.seconds, rest);
      break;
    case "ask":
      change(id, {
        entries: [...entries, { kind: "question", question: beat.question }],
        status: "question",
        isUnread: true,
        age: "now",
      });
      break;
    case "finish":
      change(id, {
        entries: [
          ...entries,
          { kind: "text", text: beat.text },
          ...(beat.files ? [{ kind: "changes" as const, files: beat.files }] : []),
        ],
        status: "idle",
        isUnread: true,
        age: "now",
      });
      if (id === FIRST_FOLLOWED && find("images").status === "working") resume("images", 3, IMAGES_ASK);
  }
}
