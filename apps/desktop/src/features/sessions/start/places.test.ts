import { describe, expect, it } from "vitest";

import type { KnownHost, Project } from "@mino/client";

import { hostChoices, projectChoices, resolvePlace } from "./places";

const project = (id: string, name: string): Project => ({ id, name, path: `/${id}` });

const host = (id: string, projects: Project[], isOffline = false): KnownHost => ({
  id,
  name: id,
  isLocal: id === "local",
  isOffline,
  seenAtMs: 0,
  sessions: [],
  projects,
  agents: [],
});

describe("places", () => {
  const local = host("local", [project("l1", "shop"), project("l2", "notes")]);
  const mini = host("mini", [project("m1", "shop"), project("m2", "blog")]);
  const box = host("box", [project("b1", "homelab")], true);
  const hosts = [local, mini, box];

  it("lists a project once when several machines have it", () => {
    const choices = projectChoices(hosts, { host: mini, project: null });
    expect(choices.map(({ name, place, isOffline }) => [name, place.host, isOffline])).toEqual([
      ["shop", "mini", false],
      ["notes", "local", false],
      ["blog", "mini", false],
      ["homelab", "box", true],
    ]);
  });

  it("tells projects with the same name on one machine apart by path", () => {
    const twice = host("local", [project("a", "api"), project("b", "api")]);
    const choices = projectChoices([twice], { host: twice, project: null });
    expect(choices.map(({ note }) => note)).toEqual(["/a", "/b"]);
  });

  it("offers only machines that have the project", () => {
    const choices = hostChoices(hosts, { host: local, project: local.projects[0] });
    expect(choices.map(({ place }) => place)).toEqual([
      { host: "local", project: "l1" },
      { host: "mini", project: "m1" },
    ]);
    expect(hostChoices(hosts, { host: local, project: null })).toHaveLength(3);
  });

  it("falls back to this machine when the last one is away", () => {
    expect(resolvePlace(hosts, { host: "box", project: "b1" })).toEqual({ host: local, project: null });
    expect(resolvePlace(hosts, { host: "mini", project: "m2" })).toEqual({ host: mini, project: mini.projects[1] });
  });
});
