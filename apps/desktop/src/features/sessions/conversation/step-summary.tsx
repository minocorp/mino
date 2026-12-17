import type { StepEntry } from "@mino/client";

import type { SessionRef } from "../workspace";

import { Disclosure } from "./disclosure";
import { StepList } from "./step-list";
import { rowsOf, summaryOf } from "./steps";

type StepSummaryProps = {
  session: SessionRef;
  steps: readonly StepEntry[];
};

export function StepSummary({ session, steps }: StepSummaryProps) {
  if (rowsOf(steps).length === 1) {
    return <StepList session={session} steps={steps} />;
  }
  return (
    <Disclosure isQuiet label={<span className="text-muted-foreground">{summaryOf(steps)}</span>}>
      <div className="pt-1.5 pl-4">
        <StepList session={session} steps={steps} />
      </div>
    </Disclosure>
  );
}
