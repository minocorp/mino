import { CheckIcon, ChevronDownIcon } from "lucide-react";

import type { AgentCatalog, ModelChoice } from "@mino/client";
import { Button } from "@mino/ui/components/button";
import { LevelSlider } from "@mino/ui/components/level-slider";
import { Popover, PopoverContent, PopoverTrigger } from "@mino/ui/components/popover";

import { AgentIcon } from "../agent-icon";
import { effortName } from "../format";

import { chooseModel, findModel } from "./model-choice";

type ModelMenuProps = {
  catalogs: readonly AgentCatalog[];
  choice: ModelChoice | null;
  onChoose: (choice: ModelChoice) => void;
};

export function ModelMenu({ catalogs, choice, onChoose }: ModelMenuProps) {
  const model = choice ? findModel(catalogs, choice) : undefined;
  const efforts = model?.efforts ?? [];
  const level = Math.max(efforts.indexOf(choice?.effort ?? ""), 0);

  return (
    <Popover>
      <PopoverTrigger render={<Button variant="ghost" size="sm" className="min-w-0 gap-1.5 px-2" />}>
        {choice && <AgentIcon agent={choice.agent} />}
        <span className="truncate">{model?.name ?? choice?.model ?? "No model"}</span>
        {choice?.effort && <span className="font-normal text-muted-foreground">{effortName(choice.effort)}</span>}
        <ChevronDownIcon className="size-3.5" />
      </PopoverTrigger>
      <PopoverContent align="end" aria-label="Model" className="w-62 gap-0 p-1">
        {catalogs.map((catalog) => (
          <section key={catalog.agent} aria-label={catalog.name}>
            <h3 className="flex items-center gap-1.5 px-2 py-1.5 text-xs font-medium text-muted-foreground">
              <AgentIcon agent={catalog.agent} className="size-3.5" />
              {catalog.name}
            </h3>
            {catalog.error && <p className="px-2 pb-1.5 text-xs text-muted-foreground">{catalog.error}</p>}
            {catalog.models.map((listed) => (
              <button
                key={listed.id}
                type="button"
                aria-pressed={listed === model}
                onClick={() => onChoose(chooseModel(catalog.agent, listed, choice?.effort))}
                className="flex h-8 w-full items-center justify-between rounded-sm px-2 text-left outline-none hover:bg-accent focus-visible:bg-accent"
              >
                {listed.name}
                {listed === model && <CheckIcon className="size-4" />}
              </button>
            ))}
          </section>
        ))}
        {choice && efforts.length > 1 && (
          <div className="-mx-1 mt-1 flex flex-col gap-2 border-t px-3 pt-2.5 pb-2">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Effort</span>
              <span className="font-medium">{effortName(efforts[level])}</span>
            </div>
            <LevelSlider
              aria-label="Effort"
              levels={efforts.map(effortName)}
              value={level}
              onValueChange={(next) => onChoose({ ...choice, effort: efforts[next] })}
            />
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
}
