import { FileText } from "lucide-react";
import type { ReactNode } from "react";
import type { StepGroup, StepRow } from "@mino/client";
import type { Step } from "@mino/proto";

import { Spinner } from "@mino/ui/components/spinner";
import { FileLink, openFileReference, useCanViewFiles } from "@/entities/session";
import { useRefresh } from "@/shared/lib/useRefresh";
import { IconButton } from "@/shared/ui/IconButton";
import { LineCounts } from "@/shared/ui/LineCounts";
import { OutputLines } from "@/shared/ui/OutputLines";
import { describeSteps, stepTarget, stepVerb } from "../lib/stepText";
import { useTranscript } from "../model/TranscriptContext";
import { Disclosure } from "./Disclosure";

export function Steps({ id, groups, isListed = false }: { id: number; groups: StepGroup[]; isListed?: boolean }) {
  const { openKeys, toggle } = useTranscript();
  if (isListed || groups.length === 1) return <StepList groups={groups} />;

  const key = `steps-${id}`;
  const steps = groups.flatMap((group) => (group.kind === "single" ? [group.step] : group.steps));
  return (
    <Disclosure
      label={describeSteps(steps.map(({ step }) => step))}
      isOpen={openKeys.has(key)}
      onToggle={() => toggle(key)}
    >
      <div className="pt-2 pl-4">
        <StepList groups={groups} />
      </div>
    </Disclosure>
  );
}

function StepList({ groups }: { groups: StepGroup[] }) {
  return (
    <div className="flex flex-col gap-2">
      {groups.map((group) =>
        group.kind === "looked" ? (
          <LookedSteps key={`looked-${group.id}`} id={group.id} steps={group.steps} />
        ) : (
          <SingleStep key={group.step.id} {...group.step} />
        ),
      )}
    </div>
  );
}

function LookedSteps({ id, steps }: { id: number; steps: StepRow[] }) {
  const { openKeys, toggle } = useTranscript();
  const key = `looked-${id}`;
  return (
    <Disclosure
      label={describeSteps(steps.map(({ step }) => step))}
      isOpen={openKeys.has(key)}
      onToggle={() => toggle(key)}
    >
      <Details>
        {steps.map(({ id, step }) => (
          <div key={id} className="min-h-5 text-muted-foreground">
            <LookedStep step={step} />
          </div>
        ))}
      </Details>
    </Disclosure>
  );
}

function LookedStep({ step: { action, target } }: { step: Step }) {
  if (action === "read") return <FileLink reference={target}>{target}</FileLink>;
  return action === "search" ? `Searched ${target}` : target;
}

function SingleStep({ id, step }: StepRow) {
  const { openKeys, stepDetails, toggle, loadStepDetail } = useTranscript();
  const canViewFiles = useCanViewFiles();
  const key = `step-${id}`;
  const isOpen = openKeys.has(key);
  const detail = stepDetails.get(id);
  const isBackground = Boolean(step.is_background);
  useRefresh(() => loadStepDetail(id), { isActive: isOpen && isBackground, isRunning: step.status === "running" });
  if (!isBackground && (step.action === "browse" || step.action === "use")) return <StepLabel step={step} />;

  const handleToggle = () => {
    toggle(key);
    if (!isOpen && !isBackground && detail === undefined) void loadStepDetail(id);
  };

  const viewButton = canViewFiles && (step.action === "read" || step.action === "edit") && (
    <IconButton label="View File" size="icon-xs" onClick={() => void openFileReference(step.target)}>
      <FileText />
    </IconButton>
  );

  return (
    <Disclosure label={<StepLabel step={step} />} isOpen={isOpen} onToggle={handleToggle} action={viewButton}>
      {detail === undefined ? (
        <Spinner className="mt-2 text-muted-foreground" />
      ) : (
        <Details>
          <OutputLines text={detail} />
        </Details>
      )}
    </Disclosure>
  );
}

function StepLabel({ step }: { step: Step }) {
  return (
    <span className="inline-flex max-w-full min-w-0 items-center gap-1.5 text-muted-foreground">
      <span className="shrink-0">{stepVerb(step)}</span>
      <span title={step.target} className="truncate text-foreground">
        {stepTarget(step)}
      </span>
      <LineCounts added={step.added ?? 0} removed={step.removed ?? 0} />
      {step.status === "running" && step.is_background && <span className="shrink-0">in background</span>}
      {step.status === "failed" && <span className="shrink-0 text-destructive">failed</span>}
      {step.status === "stopped" && <span className="shrink-0">stopped</span>}
    </span>
  );
}

function Details({ children }: { children: ReactNode }) {
  return (
    <div className="surface mt-2 max-h-80 overflow-auto px-3 py-2 font-mono text-xs/[20px] whitespace-pre select-text">
      {children}
    </div>
  );
}
