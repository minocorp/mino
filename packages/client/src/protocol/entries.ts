import type { Entry } from "./generated";

export type MessageEntry = Extract<Entry, { kind: "message" }>;
export type TextEntry = Extract<Entry, { kind: "text" }>;
export type StepEntry = Extract<Entry, { kind: "step" }>;
export type QuestionEntry = Extract<Entry, { kind: "question" }>;
