import type { Agent, FileChange, Question, SessionStatus, Step } from "@mino/proto";

export type Tone = "question" | "unread" | "working" | "calm";

export type DemoEntry =
  | { kind: "message"; text: string }
  | { kind: "text"; text: string }
  | { kind: "question"; question: Question; answer?: string }
  | { kind: "changes"; files: FileChange[] }
  | ({ kind: "step" } & Step);

export interface DemoSession {
  id: string;
  title: string;
  agent: Agent;
  model: string;
  project: string;
  computer: string;
  status: SessionStatus;
  isUnread: boolean;
  age: string;
  workingSince: number;
  entries: DemoEntry[];
}

export type Beat =
  | { kind: "step"; step: Omit<Step, "status">; seconds: number }
  | { kind: "ask"; question: Question }
  | { kind: "finish"; text: string; files?: FileChange[] };

const RANK: Record<Tone, number> = { question: 0, unread: 1, working: 2, calm: 3 };

export function toneOf(session: DemoSession): Tone {
  if (session.status === "question") return "question";
  if (session.status === "working") return "working";
  return session.isUnread ? "unread" : "calm";
}

export function mostUrgent(sessions: DemoSession[]): DemoSession | undefined {
  return sessions.toSorted((a, b) => RANK[toneOf(a)] - RANK[toneOf(b)])[0];
}

export function openQuestion(session: DemoSession): Question | undefined {
  const last = session.entries.at(-1);
  return last?.kind === "question" && last.answer === undefined ? last.question : undefined;
}

export function runningStep(session: DemoSession): Step | undefined {
  const last = session.entries.at(-1);
  return last?.kind === "step" && last.status === "running" ? last : undefined;
}

export function latestReply(session: DemoSession): string | undefined {
  return session.entries.findLast((entry) => entry.kind === "text")?.text;
}

export function latestChanges(session: DemoSession): FileChange[] {
  const last = session.entries.at(-1);
  return last?.kind === "changes" ? last.files : [];
}
