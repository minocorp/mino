import type { StepEntry } from "@mino/client";

import { LineCounts } from "./line-counts";
import { doneVerb, shownTarget } from "./steps";

type StepLabelProps = {
  step: StepEntry;
};

export function StepLabel({ step }: StepLabelProps) {
  return (
    <>
      <span className="shrink-0 text-muted-foreground">{doneVerb(step)}</span>
      <span title={step.target} className="min-w-0 truncate">
        {shownTarget(step)}
      </span>
      <LineCounts added={step.added} removed={step.removed} />
      {step.status === "failed" && <span className="shrink-0 text-destructive">Failed</span>}
      {step.status === "stopped" && <span className="shrink-0 text-muted-foreground">Stopped</span>}
    </>
  );
}
