import { ChevronDown } from "lucide-react";
import { useMemo } from "react";
import type { AgentCatalog, ModelChoice } from "@mino/proto";

import { Button } from "@mino/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@mino/ui/components/dropdown-menu";
import { AgentMark } from "@/entities/agent";
import { chooseModel, effortLabel, listModels } from "../model/models";

const EFFORT_BAR_HEIGHTS = [4, 6, 8, 10];

function EffortBars({ level, count }: { level: number; count: number }) {
  const filled = Math.max(1, Math.round(((level + 1) / count) * EFFORT_BAR_HEIGHTS.length));
  return (
    <svg viewBox="0 0 14 14" fill="currentColor" aria-hidden>
      {EFFORT_BAR_HEIGHTS.map((height, index) => (
        <rect
          key={height}
          x={1 + index * 3.25}
          y={12 - height}
          width={2.25}
          height={height}
          rx={1}
          className={index < filled ? "text-foreground" : "text-subtle-foreground/40"}
        />
      ))}
    </svg>
  );
}

export function ModelPicker({
  catalogs,
  choice,
  onChoose,
  finalFocus,
}: {
  catalogs: AgentCatalog[];
  choice: ModelChoice | null;
  onChoose: (choice: ModelChoice) => void;
  finalFocus: () => HTMLElement | null;
}) {
  const models = useMemo(() => listModels(catalogs), [catalogs]);
  const active = models.find((model) => model.agent === choice?.agent && model.id === choice.model);
  const failed = catalogs.filter((catalog) => catalog.error);
  const efforts = active && active.efforts.length > 1 ? active.efforts : [];

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            variant="ghost"
            size="sm"
            data-testid="btn-model-selector"
            className="min-w-0 shrink px-2 hover:bg-state-hover dark:hover:bg-state-hover"
          >
            {choice && <AgentMark agent={choice.agent} size={14} />}
            <span className="truncate">{active?.name ?? choice?.model ?? "No model"}</span>
            {choice?.effort && (
              <span className="shrink-0 font-normal text-muted-foreground @max-3xs:hidden">
                {effortLabel(choice.effort)}
              </span>
            )}
            <ChevronDown className="size-3 text-subtle-foreground" />
          </Button>
        }
      />
      <DropdownMenuContent side="top" finalFocus={finalFocus} className="w-54">
        <DropdownMenuRadioGroup value={active}>
          <DropdownMenuLabel>Model</DropdownMenuLabel>
          {models.map((model) => (
            <DropdownMenuRadioItem
              key={`${model.agent}:${model.id}`}
              value={model}
              closeOnClick={model.efforts.length <= 1}
              onClick={() => onChoose(chooseModel(model, choice?.effort))}
            >
              <AgentMark agent={model.agent} />
              {model.name}
            </DropdownMenuRadioItem>
          ))}
          {failed.map(({ agent, name, error }) => (
            <DropdownMenuItem key={agent} disabled>
              <AgentMark agent={agent} />
              {name}
              <span className="truncate text-xs text-muted-foreground">{error}</span>
            </DropdownMenuItem>
          ))}
        </DropdownMenuRadioGroup>
        {active && efforts.length > 0 && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuRadioGroup
              value={choice?.effort}
              onValueChange={(effort) => onChoose(chooseModel(active, effort))}
            >
              <DropdownMenuLabel>Effort</DropdownMenuLabel>
              {efforts.map((effort, index) => (
                <DropdownMenuRadioItem key={effort} value={effort} closeOnClick>
                  <EffortBars level={index} count={efforts.length} />
                  {effortLabel(effort)}
                </DropdownMenuRadioItem>
              ))}
            </DropdownMenuRadioGroup>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
