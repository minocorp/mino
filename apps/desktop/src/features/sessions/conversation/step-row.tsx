import { ActionMenu, copyAction } from "@mino/ui/components/action-menu";

import type { SessionRef } from "../workspace";

import { DetailLines } from "./detail-lines";
import { Disclosure } from "./disclosure";
import { StepDetail } from "./step-detail";
import { StepLabel } from "./step-label";
import { lookedAt, summaryOf, type StepGroup } from "./steps";

type StepRowProps = {
  session: SessionRef;
  row: StepGroup;
};

export function StepRow({ session, row }: StepRowProps) {
  if (row.kind === "reads") {
    return (
      <Disclosure isQuiet label={<span className="text-muted-foreground">{summaryOf(row.steps)}</span>}>
        <DetailLines lines={lookedAt(row.steps)} />
      </Disclosure>
    );
  }
  const { step } = row;
  if (step.action === "browse" || step.action === "use") {
    return (
      <div className="flex min-w-0 items-center gap-2 text-sm">
        <StepLabel step={step} />
      </div>
    );
  }
  const copy = copyAction(step.action === "run" ? "Copy command" : "Copy path", step.target);
  return (
    <ActionMenu groups={[[copy]]}>
      <Disclosure isQuiet label={<StepLabel step={step} />}>
        <StepDetail session={session} step={step.id} />
      </Disclosure>
    </ActionMenu>
  );
}
