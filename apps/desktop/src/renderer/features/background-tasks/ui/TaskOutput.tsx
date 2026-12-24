import { useRef } from "react";
import type { InboxItem } from "@mino/client";
import type { BackgroundTask, StepStatus } from "@mino/proto";
import type { TaskOutputRef } from "@mino/state";

import { Spinner } from "@mino/ui/components/spinner";
import { keyOf } from "@/entities/session";
import { formatElapsed } from "@/shared/lib/format";
import { useFollowEnd } from "@/shared/lib/useFollowEnd";
import { useNow } from "@/shared/lib/useNow";
import { useMino } from "@/shared/model/store";
import { CopyButton } from "@/shared/ui/CopyButton";
import { OutputLines } from "@/shared/ui/OutputLines";
import { PanelNote } from "@/shared/ui/PanelNote";
import { useTaskOutput } from "../model/useTaskOutput";
import { StopTaskButton } from "./StopTaskButton";

const ENDINGS: Record<StepStatus, string> = {
  running: "Ended",
  done: "Finished",
  failed: "Failed",
  stopped: "Stopped",
};

function useStepStatus(item: InboxItem, { entry, subagent }: TaskOutputRef): StepStatus | null {
  return useMino((s) => {
    if (subagent) return null;
    const step = s.hydratedSessions[keyOf(item)]?.transcript.entries.find(({ id }) => id === entry);
    return step?.kind === "step" ? step.status : null;
  });
}

export function TaskOutput({ item, task, isVisible }: { item: InboxItem; task: TaskOutputRef; isVisible: boolean }) {
  const running = item.isOffline ? undefined : item.session.background?.find(({ id }) => id === task.id);
  const status = useStepStatus(item, task);
  const { output, error } = useTaskOutput(item, task, { isRunning: Boolean(running), isVisible });

  return (
    <div data-testid="task-output" className="flex min-h-0 flex-1 flex-col">
      <div className="flex h-9 shrink-0 items-center gap-1 border-b border-border pr-2 pl-3 text-xs text-muted-foreground">
        {running ? <Running task={running} /> : <span>{ENDINGS[status ?? "running"]}</span>}
        <div className="ml-auto flex shrink-0 items-center gap-1">
          {output && <CopyButton text={output} label="Copy Output" />}
          {running && <StopTaskButton host={item.host} session={item.session.id} task={task.id} />}
        </div>
      </div>
      {output === null ? (
        <PanelNote>{item.isOffline ? "This computer is offline" : (error ?? <Spinner />)}</PanelNote>
      ) : (
        <Output text={output} />
      )}
    </div>
  );
}

function Running({ task }: { task: BackgroundTask }) {
  const nowMs = useNow(true);
  return <span className="tabular-nums">Running for {formatElapsed(nowMs - task.started_at_ms)}</span>;
}

function Output({ text }: { text: string }) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const { trackScroll } = useFollowEnd(scrollRef, contentRef);
  return (
    <div
      ref={scrollRef}
      onScroll={({ currentTarget }) => trackScroll(currentTarget)}
      className="min-h-0 flex-1 overflow-auto select-text"
    >
      <div ref={contentRef} className="w-max min-w-full px-3 py-2 font-mono text-xs/[20px] whitespace-pre">
        <OutputLines text={text} />
      </div>
    </div>
  );
}
