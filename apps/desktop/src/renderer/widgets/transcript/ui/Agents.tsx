import { Bot } from "lucide-react";
import type { StepRow } from "@mino/client";
import type { Step, Subagent } from "@mino/proto";

import { openSubagent } from "@/features/panel-tabs";
import { formatElapsed } from "@/shared/lib/format";
import { useNow } from "@/shared/lib/useNow";
import { describeActivity } from "../lib/stepText";

export function Agents({ steps }: { steps: StepRow[] }) {
  return (
    <div className="surface @container flex flex-col p-1.5">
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
      className="row h-8 w-full min-w-0 gap-2 px-2 text-muted-foreground"
    >
      {isRunning ? (
        <span className="flex size-3.5 shrink-0 items-center justify-center">
          <span className="size-1.5 rounded-full bg-foreground" />
        </span>
      ) : (
        <Bot className="size-3.5 shrink-0" />
      )}
      <span className="hidden shrink-0 @3xs:inline">Agent</span>
      <span className="min-w-16 truncate font-medium text-foreground">{step.target}</span>
      {isRunning && subagent.doing && <span className="min-w-0 truncate">{describeActivity(subagent.doing)}</span>}
      {step.status === "failed" && <span className="shrink-0 text-destructive">failed</span>}
      {step.status === "stopped" && <span className="shrink-0">stopped</span>}
      <span className="ml-auto shrink-0 text-xs tabular-nums">{formatElapsed(durationMs)}</span>
    </button>
  );
}
