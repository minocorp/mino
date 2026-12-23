import type { Agent, AgentCatalog, ModelChoice } from "@mino/proto";

const PREFERRED_EFFORT = "high";

const EFFORT_LABELS: Record<string, string> = { xhigh: "Extra High" };

interface ModelOption {
  agent: Agent;
  id: string;
  name: string;
  efforts: string[];
  defaultEffort: string | null;
}

export function effortLabel(effort: string): string {
  return EFFORT_LABELS[effort] ?? effort.charAt(0).toUpperCase() + effort.slice(1);
}

export function listModels(catalogs: AgentCatalog[]): ModelOption[] {
  return catalogs.flatMap(({ agent, models }) =>
    models.map((model) => ({
      agent,
      id: model.id,
      name: model.name,
      efforts: model.efforts,
      defaultEffort: model.default_effort ?? null,
    })),
  );
}

export function chooseModel(model: ModelOption, preferredEffort?: string | null): ModelChoice {
  const wanted = preferredEffort ?? model.defaultEffort ?? PREFERRED_EFFORT;
  const effort = model.efforts.includes(wanted) ? wanted : (model.efforts.at(-1) ?? null);
  return { agent: model.agent, model: model.id, effort };
}

export function resolveStartingChoice(catalogs: AgentCatalog[], last: ModelChoice | null): ModelChoice | null {
  const known = listModels(catalogs).find((model) => model.agent === last?.agent && model.id === last.model);
  if (known) return chooseModel(known, last?.effort);

  const catalog = catalogs.find(({ models }) => models.length > 0);
  if (!catalog) return null;
  const defaultId = catalog.models.find((model) => model.is_default)?.id;
  const models = listModels([catalog]);
  return chooseModel(models.find((model) => model.id === defaultId) ?? models[0]);
}
