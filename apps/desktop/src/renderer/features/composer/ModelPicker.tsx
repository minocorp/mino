import { ChevronDown } from "lucide-react";
import { useMemo } from "react";
import type { AgentCatalog, ModelChoice } from "@mino/proto";

import { AgentMark } from "@/components/AgentMark";
import { Menu, MenuDivider, MenuHeading, MenuItem } from "@/components/ui/menu";
import { chooseModel, effortLabel, listModels } from "./models";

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
    <Menu
      side="top"
      finalFocus={finalFocus}
      className="w-54"
      trigger={
        <button type="button" data-testid="btn-model-selector" className="row h-7 min-w-0 rounded-full px-2 gap-1.5">
          {choice && <AgentMark agent={choice.agent} size={14} />}
          <span className="font-medium truncate">{active?.name ?? choice?.model ?? "No model"}</span>
          {choice?.effort && (
            <span className="shrink-0 text-muted-foreground @max-3xs:hidden">{effortLabel(choice.effort)}</span>
          )}
          <ChevronDown className="size-3 shrink-0 text-subtle-foreground" />
        </button>
      }
    >
      <MenuHeading>Model</MenuHeading>
      {models.map((model) => (
        <MenuItem
          key={`${model.agent}:${model.id}`}
          title={model.name}
          icon={<AgentMark agent={model.agent} size={14} />}
          isChecked={model === active}
          closeOnClick={model.efforts.length <= 1}
          onClick={() => onChoose(chooseModel(model, choice?.effort))}
        />
      ))}
      {failed.map((catalog) => (
        <MenuItem
          key={catalog.agent}
          title={catalog.name}
          note={catalog.error}
          icon={<AgentMark agent={catalog.agent} size={14} />}
          disabled
        />
      ))}
      {active && efforts.length > 0 && (
        <>
          <MenuDivider />
          <MenuHeading>Effort</MenuHeading>
          {efforts.map((effort, index) => (
            <MenuItem
              key={effort}
              title={effortLabel(effort)}
              icon={<EffortBars level={index} count={efforts.length} />}
              isChecked={choice?.effort === effort}
              onClick={() => onChoose(chooseModel(active, effort))}
            />
          ))}
        </>
      )}
    </Menu>
  );
}
