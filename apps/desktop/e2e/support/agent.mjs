import { randomUUID } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import readline from "node:readline";

const MODELS = [
  { value: "default", resolvedModel: "claude-opus", displayName: "Default" },
  {
    value: "opus",
    resolvedModel: "claude-opus",
    displayName: "Opus",
    supportedEffortLevels: ["low", "medium", "high"],
  },
  { value: "haiku", resolvedModel: "claude-haiku", displayName: "Haiku" },
];
const COMMANDS = [{ name: "compact", description: "Shorten the conversation" }];
const QUESTION = {
  question: "Which storage should it use?",
  options: [
    { label: "SQLite", description: "One local file" },
    { label: "Postgres", description: "A shared server" },
  ],
  multiSelect: false,
};

const waiting = [];
const answers = new Map();
let isBusy = false;
let interrupt = null;

const send = (message) => process.stdout.write(`${JSON.stringify(message)}\n`);
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function assistant(block) {
  send({ type: "assistant", uuid: randomUUID(), parent_tool_use_id: null, message: { content: [block] } });
}

async function say(text) {
  send({ type: "stream_event", event: { type: "content_block_start", content_block: { type: "text", text: "" } } });
  for (let at = 0; at < text.length; at += 400) {
    const delta = { type: "text_delta", text: text.slice(at, at + 400) };
    send({ type: "stream_event", event: { type: "content_block_delta", delta } });
    await pause(2);
  }
  assistant({ type: "text", text });
}

function useTool(name, input, content, outcome) {
  const id = randomUUID();
  assistant({ type: "tool_use", id, name, input });
  send({
    type: "user",
    parent_tool_use_id: null,
    message: { content: [{ type: "tool_result", tool_use_id: id, content }] },
    tool_use_result: outcome,
  });
}

function writeFiles(count) {
  for (let index = 1; index <= count; index++) {
    const file = path.join(process.cwd(), "src", `file-${index}.ts`);
    const lines = Array.from({ length: 40 }, (_, line) => `export const value_${index}_${line} = ${line};`);
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(file, `${lines.join("\n")}\n`);
    useTool("Write", { file_path: file }, "ok", { content: lines.join("\n") });
  }
}

function changeTasks(ids) {
  const tasks = ids.map((task_id) => ({ task_id, task_type: "local_agent" }));
  send({ type: "system", subtype: "background_tasks_changed", tasks });
}

function startSubagent(description) {
  const agent = { id: randomUUID().slice(0, 8), tool: randomUUID() };
  const inside = (block) =>
    send({ type: "assistant", uuid: randomUUID(), parent_tool_use_id: agent.tool, message: { content: [block] } });
  const prompt = `${description} and report back.`;
  const input = { description, prompt, subagent_type: "Explore", run_in_background: true };
  assistant({ type: "tool_use", id: agent.tool, name: "Agent", input });
  send({
    type: "system",
    subtype: "task_started",
    task_id: agent.id,
    tool_use_id: agent.tool,
    task_type: "local_agent",
    description,
    subagent_type: "Explore",
    prompt,
  });
  inside({ type: "tool_use", id: randomUUID(), name: "Bash", input: { command: `check ${description}` } });
  return { ...agent, inside };
}

async function delegate(ms) {
  const agents = ["Audit prices", "Audit stock"].map(startSubagent);
  changeTasks(agents.map(({ id }) => id));
  interrupt = () => changeTasks([]);
  await say("Launched both.");
  if (ms > 0) setTimeout(() => finishSubagents(agents), ms);
}

async function finishSubagents(agents) {
  for (const { id, inside } of agents) {
    inside({ type: "text", text: `Report of ${id}` });
    send({ type: "system", subtype: "task_notification", task_id: id, status: "completed", summary: "done" });
  }
  changeTasks([]);
  send({ type: "system", subtype: "init" });
  await say("Both agents are back.");
  send({ type: "result", subtype: "success", is_error: false, result: "ok" });
}

function longReply(sections) {
  return Array.from(
    { length: sections },
    (_, index) =>
      `## Section ${index + 1}\n\nParagraph with \`inline code\` and **bold** text.\n\n- first\n- second\n\n\`\`\`ts\nexport const section = ${index + 1};\n\`\`\``,
  ).join("\n\n");
}

async function ask() {
  const id = randomUUID();
  const { promise, resolve } = Promise.withResolvers();
  answers.set(id, resolve);
  const request = { subtype: "can_use_tool", tool_name: "AskUserQuestion", input: { questions: [QUESTION] } };
  send({ type: "control_request", request_id: id, request });
  const { updatedInput: input } = await promise;
  await say(`Using ${Object.values(input.answers).join(", ")}.`);
}

async function show(paths) {
  const id = randomUUID();
  const { promise, resolve } = Promise.withResolvers();
  answers.set(id, resolve);
  const images = paths.map((file) => ({ path: file, caption: path.parse(file).name }));
  const params = { name: "show_images", arguments: { images } };
  const message = { jsonrpc: "2.0", id: 1, method: "tools/call", params };
  send({ type: "control_request", request_id: id, request: { subtype: "mcp_message", server_name: "mino", message } });
  const { mcp_response } = await promise;
  await say(mcp_response.result.content[0].text);
}

async function perform(text) {
  const [, command, count] = /^(write|long|ask|wait|run|delegate)\s*(\d*)/.exec(text) ?? [];
  if (text.startsWith("show ")) return show(text.split(" ").slice(1));
  if (command === "write") writeFiles(Number(count));
  if (command === "run") useTool("Bash", { command: "ls" }, "README.md\nsrc", {});
  if (command === "long") return say(longReply(Number(count)));
  if (command === "ask") return ask();
  if (command === "delegate") return delegate(Number(count));
  if (command === "wait") {
    const { promise, resolve } = Promise.withResolvers();
    interrupt = resolve;
    return promise;
  }
  return say(`Done: ${text}`);
}

async function work() {
  if (isBusy) return;
  isBusy = true;
  for (let next = waiting.shift(); next; next = waiting.shift()) {
    send({ type: "command_lifecycle", command_uuid: next.uuid, state: "started" });
    await perform(next.text);
    send({ type: "result", subtype: "success", is_error: false, result: "ok" });
  }
  isBusy = false;
}

function reply(id, response) {
  send({ type: "control_response", response: { subtype: "success", request_id: id, response } });
}

function control({ request_id, request }) {
  switch (request.subtype) {
    case "initialize":
      return reply(request_id, { models: MODELS, commands: COMMANDS });
    case "generate_session_title":
      return reply(request_id, { title: request.description.slice(0, 40) });
    case "cancel_async_message": {
      const at = waiting.findIndex(({ uuid }) => uuid === request.message_uuid);
      if (at >= 0) waiting.splice(at, 1);
      return reply(request_id, {});
    }
    case "interrupt":
      interrupt?.();
      return reply(request_id, {});
    default:
      return reply(request_id, {});
  }
}

send({ type: "system", subtype: "init", session_id: randomUUID() });

readline.createInterface({ input: process.stdin }).on("line", (line) => {
  const message = JSON.parse(line);
  if (message.type === "control_request") control(message);
  if (message.type === "control_response") {
    const { request_id, response } = message.response;
    answers.get(request_id)?.(response);
  }
  if (message.type === "user") {
    const text = message.message.content.find((block) => block.type === "text")?.text ?? "";
    waiting.push({ uuid: message.uuid, text });
    void work();
  }
});
