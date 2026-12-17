import type { StepEntry } from "@mino/client";

import type { SessionRef } from "../workspace";

import { StepRow } from "./step-row";
import { rowsOf } from "./steps";

type StepListProps = {
  session: SessionRef;
  steps: readonly StepEntry[];
};

export function StepList({ session, steps }: StepListProps) {
  return (
    <ul className="flex flex-col gap-1.5">
      {rowsOf(steps).map((row) => (
        <li key={row.id}>
          <StepRow session={session} row={row} />
        </li>
      ))}
    </ul>
  );
}
