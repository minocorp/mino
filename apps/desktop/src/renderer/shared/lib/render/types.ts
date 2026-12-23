import type { FileDiff } from "@mino/proto";

export type RenderedMdBlock =
  | { kind: "html"; key: string; html: string }
  | { kind: "code"; key: string; lang: string; raw: string; html: string }
  | { kind: "mermaid"; key: string; code: string }
  | { kind: "math"; key: string; html: string };

export interface CodeSpan {
  text: string;
  changed?: boolean;
  color?: string;
}

export interface ParsedDiffLine {
  kind: "context" | "add" | "del" | "hunk";
  oldLine: number | null;
  newLine: number | null;
  text: string;
  spans: CodeSpan[];
}

export interface SplitDiffRow {
  left: ParsedDiffLine | null;
  right: ParsedDiffLine | null;
}

export interface ParsedFileDiff {
  path: string;
  added: number;
  removed: number;
  lang: string;
  unified: ParsedDiffLine[];
  split: SplitDiffRow[];
}

export interface WorkerRequest {
  id: number;
  input:
    | { kind: "markdown"; text: string }
    | { kind: "diff"; files: FileDiff[] }
    | { kind: "code"; path: string; text: string };
}

export type WorkerResponse =
  { id: number; output: RenderedMdBlock[] | ParsedFileDiff[] | CodeSpan[][] } | { id: number; error: string };
