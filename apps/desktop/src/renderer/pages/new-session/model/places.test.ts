import { expect, test } from "bun:test";
import type { KnownHost } from "@mino/client";

import { listHostChoices, listProjectChoices, resolvePlace } from "./places";

const host = (id: string, projects: Array<[id: string, name: string]>, fields: Partial<KnownHost> = {}): KnownHost => ({
  id,
  name: id,
  os: null,
  isLocal: id === "local",
  state: "connected",
  seenAtMs: 0,
  status: null,
  settings: null,
  isUpdateWaiting: false,
  projects: projects.map(([projectId, name]) => ({ id: projectId, name, path: `/${projectId}` })),
  sessions: [],
  agents: [],
  ...fields,
});

test("falls back to the local host when the saved one is offline", () => {
  const hosts = [host("local", []), host("lab", [["p", "mino"]], { state: "offline" })];
  expect(resolvePlace(hosts, { host: "lab", project: "p" })).toEqual({ host: hosts[0], project: null });
  expect(resolvePlace([], { host: "local", project: null })).toBeNull();
});

test("lists a project shared by several hosts once, on the chosen host", () => {
  const hosts = [host("local", [["a", "mino"]]), host("lab", [["b", "mino"]])];
  const choices = listProjectChoices(hosts, { host: hosts[1], project: hosts[1].projects[0] });
  expect(choices).toMatchObject([{ id: "lab/b", note: null, isChosen: true }]);
});

test("tells same-named projects on one host apart by path", () => {
  const local = host("local", [
    ["a", "mino"],
    ["b", "mino"],
  ]);
  expect(listProjectChoices([local], { host: local, project: null }).map((choice) => choice.note)).toEqual([
    "/a",
    "/b",
  ]);
});

test("offers only hosts that have the chosen project", () => {
  const hosts = [host("local", [["a", "mino"]]), host("lab", [])];
  const choices = listHostChoices(hosts, { host: hosts[0], project: hosts[0].projects[0] });
  expect(choices.map((choice) => choice.host.id)).toEqual(["local"]);
});
