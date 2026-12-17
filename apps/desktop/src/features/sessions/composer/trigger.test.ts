import { describe, expect, it } from "vitest";

import { beginCommand, beginMention, complete, matchCommands, triggerAt } from "./trigger";

const at = (marked: string) => ({ text: marked.replace("|", ""), caret: marked.indexOf("|") });

describe("composer triggers", () => {
  it("finds a file mention before the caret", () => {
    expect(triggerAt(at("Look at @src/to| now"))).toEqual({ kind: "file", query: "src/to", start: 8, end: 15 });
    expect(triggerAt(at("@|"))).toMatchObject({ kind: "file", query: "" });
  });

  it("leaves email addresses and finished mentions alone", () => {
    expect(triggerAt(at("me@host|"))).toBeNull();
    expect(triggerAt(at("@file.ts and|"))).toBeNull();
  });

  it("finds a command only at the start", () => {
    expect(triggerAt(at("/com|"))).toMatchObject({ kind: "command", query: "com" });
    expect(triggerAt(at("run /com|"))).toBeNull();
  });

  it("replaces the typed part and keeps the rest", () => {
    const { text, caret } = at("Fix @to| please");
    const trigger = triggerAt({ text, caret });
    expect(trigger && complete(text, trigger, "@src/total.ts")).toEqual(at("Fix @src/total.ts| please"));
    expect(complete("/co", { kind: "command", query: "co", start: 0, end: 3 }, "/commit")).toEqual(at("/commit |"));
  });

  it("starts a mention at the caret and a command at the front", () => {
    expect(beginMention(at("Fix|"))).toEqual(at("Fix @|"));
    expect(beginMention(at("|"))).toEqual(at("@|"));
    expect(beginCommand(at("now|"))).toEqual(at("/| now"));
  });

  it("lists commands that start with the query first", () => {
    const commands = ["code-review", "review", "init"].map((name) => ({ name, description: "" }));
    expect(matchCommands(commands, "rev").map(({ name }) => name)).toEqual(["review", "code-review"]);
  });
});
