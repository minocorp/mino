import { Bot } from "lucide-react";
import type { StepRow } from "@mino/client";
import type { Step, Subagent } from "@mino/proto";

import { openSubagent } from "@/actions/panel";
import { Spinner } from "@/components/ui/status";
import { formatElapsed } from "@/lib/format";
import { describeActivity } from "./stepText";
import { useNow } from "./useNow";

export function Agents({ steps }: { steps: StepRow[] }) {
  return (
    <div className="flex flex-col items-start gap-2">
      {steps.map(({ id, step }) => step.subagent && <Agent key={id} step={step} subagent={step.subagent} />)}
    </div>
  );
}

function Agent({ step, subagent }: { step: Step; subagent: Subagent }) {
  const isRunning = step.status === "running";
  const nowMs = useNow(isRunning);
  const durationMs = (subagent.ended_at_ms ?? nowMs) - subagent.started_at_ms;

  return (
    <button
      type="button"
      title={subagent.role ? `${step.target} (${subagent.role})` : step.target}
      data-testid={`agent-${subagent.id}`}
      onClick={() => openSubagent(subagent.id, step.target)}
      className="inline-flex max-w-full min-w-0 cursor-pointer items-center gap-1.5 rounded-sm text-left text-muted-foreground transition-colors hover:text-foreground"
    >
      {isRunning ? <Spinner className="size-3.5" /> : <Bot className="size-3.5 shrink-0" />}
      <span className="shrink-0">Agent</span>
      <span className="min-w-16 truncate text-foreground">{step.target}</span>
      {isRunning && subagent.doing && <span className="min-w-0 truncate">{describeActivity(subagent.doing)}</span>}
      {step.status === "failed" && <span className="shrink-0 text-destructive">failed</span>}
      {step.status === "stopped" && <span className="shrink-0">stopped</span>}
      <span className="shrink-0 text-label tabular-nums">{formatElapsed(durationMs)}</span>
    </button>
  );
}
