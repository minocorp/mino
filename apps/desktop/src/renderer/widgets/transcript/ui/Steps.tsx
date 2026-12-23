import { cn } from "cn";
import type { StepGroup, StepRow } from "@mino/client";
import type { Step } from "@mino/proto";

import { Spinner } from "@mino/ui/components/spinner";
import { LineCounts } from "@/shared/ui/LineCounts";
import { describeSteps, stepTarget, stepVerb } from "../lib/stepText";
import { useTranscript } from "../model/TranscriptContext";
import { Disclosure } from "./Disclosure";

const LINE_TONES: Record<string, string> = {
  "+": "text-success",
  "-": "text-destructive",
  $: "text-foreground",
};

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
  const lines = steps.map(({ step }) => (step.action === "search" ? `Searched ${step.target}` : step.target));
  return (
    <Disclosure
      label={describeSteps(steps.map(({ step }) => step))}
      isOpen={openKeys.has(key)}
      onToggle={() => toggle(key)}
    >
      <DetailLines lines={lines} />
    </Disclosure>
  );
}

function SingleStep({ id, step }: StepRow) {
  const { openKeys, stepDetails, toggle, loadStepDetail } = useTranscript();
  if (step.action === "browse" || step.action === "use") return <StepLabel step={step} />;

  const key = `step-${id}`;
  const isOpen = openKeys.has(key);
  const detail = stepDetails.get(id);

  const handleToggle = () => {
    toggle(key);
    if (!isOpen) void loadStepDetail(id);
  };

  return (
    <Disclosure label={<StepLabel step={step} />} isOpen={isOpen} onToggle={handleToggle}>
      {detail === undefined ? (
        <Spinner className="mt-2 text-muted-foreground" />
      ) : (
        <DetailLines lines={(detail || "(no output)").split("\n")} />
      )}
    </Disclosure>
  );
}

function StepLabel({ step }: { step: Step }) {
  return (
    <span className="inline-flex max-w-full min-w-0 items-center gap-1.5 text-muted-foreground">
      <span className="shrink-0">{stepVerb(step.action)}</span>
      <span title={step.target} className="truncate text-foreground">
        {stepTarget(step)}
      </span>
      <LineCounts added={step.added ?? 0} removed={step.removed ?? 0} />
      {step.status === "failed" && <span className="shrink-0 text-destructive">failed</span>}
      {step.status === "stopped" && <span className="shrink-0">stopped</span>}
    </span>
  );
}

function DetailLines({ lines }: { lines: string[] }) {
  return (
    <div className="surface mt-2 max-h-80 overflow-auto px-3.5 py-2.5 font-mono text-xs/5 whitespace-pre select-text">
      {lines.map((line, index) => (
        <div key={index} className={cn("min-h-5 text-muted-foreground", LINE_TONES[line[0]])}>
          {line}
        </div>
      ))}
    </div>
  );
}
