import { cn } from "cn";
import { ChevronRight, SquareTerminal } from "lucide-react";
import { useState } from "react";
import type { BackgroundTask, Session } from "@mino/proto";

import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@mino/ui/components/collapsible";
import { StopTaskButton } from "@/features/background-tasks";
import { openTaskOutput } from "@/features/panel-tabs";
import { formatElapsed } from "@/shared/lib/format";
import { useNow } from "@/shared/lib/useNow";

const NO_TASKS: BackgroundTask[] = [];

export function BackgroundTasks({ host, session }: { host: string; session: Session }) {
  const [isOpen, setIsOpen] = useState(false);
  const tasks = session.background ?? NO_TASKS;
  const nowMs = useNow(tasks.length > 0);
  if (tasks.length === 0) return null;

  const rows = tasks.map((task) => (
    <div key={task.id} data-testid={`background-task-${task.id}`} className="flex h-7 items-center gap-1 pr-1">
      <button
        type="button"
        title={task.title}
        disabled={task.entry == null}
        onClick={() => openTaskOutput(task)}
        className="flex h-full min-w-0 flex-1 items-center gap-2 rounded-md px-2 text-left enabled:cursor-pointer enabled:hover:bg-state-hover"
      >
        <SquareTerminal className="size-3.5 shrink-0 text-muted-foreground" />
        <span className="min-w-0 truncate">{task.title || "Background task"}</span>
        <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
          {formatElapsed(nowMs - task.started_at_ms)}
        </span>
      </button>
      <StopTaskButton host={host} session={session.id} task={task.id} />
    </div>
  ));
  if (tasks.length === 1) return rows;

  return (
    <Collapsible open={isOpen} onOpenChange={setIsOpen}>
      <CollapsibleTrigger
        data-testid="background-tasks"
        className="flex h-7 w-full cursor-pointer items-center gap-2 rounded-md px-2 text-left hover:bg-state-hover"
      >
        <SquareTerminal className="size-3.5 shrink-0 text-muted-foreground" />
        <span className="min-w-0 truncate">{tasks.length} running in background</span>
        <ChevronRight
          className={cn("size-3 shrink-0 text-subtle-foreground transition-transform", isOpen && "rotate-90")}
        />
      </CollapsibleTrigger>
      <CollapsibleContent className="max-h-42 overflow-y-auto">{rows}</CollapsibleContent>
    </Collapsible>
  );
}
