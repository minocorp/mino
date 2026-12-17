import type { Agent, AgentCatalog, Model, ModelChoice } from "@mino/client";

const USUAL_EFFORT = "high";

export function findModel(catalogs: readonly AgentCatalog[], choice: ModelChoice): Model | undefined {
  const catalog = catalogs.find(({ agent }) => agent === choice.agent);
  return catalog?.models.find(({ id }) => id === choice.model);
}

export function chooseModel(agent: Agent, model: Model, effort?: ModelChoice["effort"]): ModelChoice {
  return { agent, model: model.id, effort: fitEffort(model, effort) };
}

export function startingChoice(catalogs: readonly AgentCatalog[], last: ModelChoice | null): ModelChoice | null {
  const known = last && findModel(catalogs, last);
  if (known) {
    return chooseModel(last.agent, known, last.effort);
  }
  const catalog = catalogs.find(({ models }) => models.length > 0);
  const model = catalog?.models.find(({ is_default }) => is_default) ?? catalog?.models[0];
  return catalog && model ? chooseModel(catalog.agent, model) : null;
}

function fitEffort({ efforts, default_effort }: Model, effort: ModelChoice["effort"]): string | undefined {
  const wanted = effort ?? default_effort ?? USUAL_EFFORT;
  return efforts.includes(wanted) ? wanted : efforts.at(-1);
}
