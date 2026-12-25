import type { KnownHost } from "@mino/client";
import type { AgentCatalog, FileDiff, TailscaleStatus, TranscriptEvent } from "@mino/proto";

export const MOCK_AGENTS: AgentCatalog[] = [
  {
    agent: "claude",
    name: "Claude Code",
    models: [
      {
        id: "opus-4-7",
        name: "Opus 4.7",
        efforts: ["low", "medium", "high", "max"],
        default_effort: "high",
        is_default: true,
      },
      {
        id: "sonnet-4-6",
        name: "Sonnet 4.6",
        efforts: ["low", "medium", "high"],
        default_effort: "medium",
        is_default: false,
      },
    ],
    commands: [
      { name: "compact", description: "Compact conversation history" },
      { name: "review", description: "Review uncommitted git diff" },
      { name: "test", description: "Run workspace tests" },
    ],
  },
  {
    agent: "codex",
    name: "Codex",
    models: [
      {
        id: "codex-5-3",
        name: "Codex 5.3",
        efforts: ["medium", "high", "xhigh"],
        default_effort: "high",
        is_default: true,
      },
    ],
    commands: [{ name: "diff", description: "Inspect working tree diff" }],
  },
  {
    agent: "antigravity",
    name: "Antigravity",
    models: [
      {
        id: "gemini-4-neon",
        name: "Gemini Neon",
        efforts: ["low", "medium", "high", "xhigh"],
        default_effort: "high",
        is_default: true,
      },
      {
        id: "gemini-4-hydrogen",
        name: "Gemini Hydrogen",
        efforts: ["low", "medium", "high", "xhigh"],
        default_effort: "high",
        is_default: false,
      },
    ],
    commands: [
      { name: "plan", description: "Plan before writing code" },
      { name: "compact", description: "Compact conversation history" },
    ],
  },
];

const MOCK_CONNECTION = Array.from({ length: 200 }, (_, index) => `const LINE_${index + 1}: usize = ${index + 1};`);

export const MOCK_FILES: Record<string, string> = {
  "README.md": "# mino\n",
  "crates/mino/src/daemon/connection.rs": MOCK_CONNECTION.join("\n"),
  "crates/mino/src/daemon/tailnet.rs": "pub const TAILNET_PORT: u16 = 6466;\n",
  "crates/mino-proto/src/session.rs": "pub struct Session;\n",
  "packages/client/src/inbox.ts": "export const inbox = [];\n",
  "packages/client/src/index.ts": 'export * from "./inbox";\n',
  "packages/state/src/index.ts": "export const state = {};\n",
  "apps/desktop/src/renderer/features/composer/Composer.tsx": "export function Composer() {\n  return null;\n}\n",
};

export const MOCK_DIFFS: FileDiff[] = [
  {
    path: "crates/mino/src/daemon/connection.rs",
    added: 34,
    removed: 2,
    diff: [
      "@@ -42,6 +42,14 @@ pub async fn serve_auto<S>(mut stream: S, principal: Principal, daemon: Arc<Daem",
      "     let prefixed = Prefixed::new(prefix, len, stream);",
      "-    serve(prefixed, principal, daemon).await;",
      "+    if len == HTTP_GET_PREFIX.len() && &prefix == HTTP_GET_PREFIX {",
      "+        serve_websocket(prefixed, principal, daemon).await;",
      "+    } else {",
      "+        serve(prefixed, principal, daemon).await;",
      "+    }",
      " }",
      "+fn reject_origin_header(req: &HttpRequest, res: HttpResponse) -> Result<HttpResponse, ErrorResponse> {",
      '+    if req.headers().contains_key("origin") {',
      '+        return Err(forbidden("browser origins are not allowed"));',
      "+    }",
      "+    Ok(res)",
      "+}",
    ].join("\n"),
  },
  {
    path: "packages/client/src/inbox.ts",
    added: 12,
    removed: 4,
    diff: [
      "@@ -48,7 +48,11 @@ export function buildInbox(hosts: KnownHost[], includeArchived = false) {",
      "   for (const host of hosts) {",
      "     const offline = isHostOffline(host.state);",
      "     for (const session of host.sessions) {",
      "+      if (!includeArchived && session.is_archived) continue;",
      "       entries.push({ attention: attentionOf(session, offline), item });",
      "     }",
      "   }",
      " }",
    ].join("\n"),
  },
];

export const MOCK_SERVING: TailscaleStatus = {
  state: "serving",
  owners: ["mino@minocorp.ai"],
  addresses: ["100.64.0.2"],
};

export function createMockHosts(): KnownHost[] {
  return [
    {
      id: "local",
      name: "Mac Studio",
      os: "darwin",
      isLocal: true,
      state: "connected",
      seenAtMs: Date.now(),
      status: {
        version: "0.1.0-mock",
        pid: 4242,
        started_at_secs: Math.floor(Date.now() / 1000) - 3600,
        clients: 1,
        tailscale: MOCK_SERVING,
        is_isolated: true,
        limits: [
          {
            agent: "claude",
            limits: [
              { window_mins: 300, used_percent: 34, resets_at_ms: Date.now() + 2 * 3_600_000 },
              { window_mins: 10_080, used_percent: 61, resets_at_ms: Date.now() + 3 * 86_400_000 },
            ],
          },
          {
            agent: "codex",
            limits: [{ window_mins: 10_080, used_percent: 93, resets_at_ms: Date.now() + 2 * 86_400_000 }],
          },
        ],
      },
      settings: { keep_awake: true, start_at_login: false },
      isUpdateWaiting: false,
      projects: [
        { id: "p1", name: "mino", path: "/Users/mino/workspace/minocorp/mino", branch: "feat/electron-desktop" },
      ],
      agents: MOCK_AGENTS,
      sessions: [
        {
          id: "s-question",
          title: "Archive & Pin RPCs",
          agent: "claude",
          model: "opus-4-7",
          effort: "high",
          project: "p1",
          worktree_branch: "mino/archive-pin-rpcs",
          pull_request: { number: 34, url: "https://github.com/minocorp/mino/pull/34", state: "open" },
          status: "question",
          is_unread: true,
          is_archived: false,
          is_pinned: true,
          queued: [],
          updated_at_ms: Date.now() - 20_000,
        },
        {
          id: "s-running",
          title: "Electron Zero-FFI Desktop",
          agent: "claude",
          model: "opus-4-7",
          effort: "high",
          project: "p1",
          worktree_branch: "mino/electron-desktop",
          pull_request: { number: 35, url: "https://github.com/minocorp/mino/pull/35", state: "draft" },
          status: "working",
          is_unread: false,
          is_archived: false,
          is_pinned: false,
          queued: [
            {
              id: "q1",
              model: "opus-4-7",
              effort: "high",
              text: "Run Playwright memory stress benchmark after build",
            },
          ],
          updated_at_ms: Date.now() - 5_000,
          working_since_ms: Date.now() - 24_000,
          context: { used_tokens: 82_400, window_tokens: 200_000 },
          background: [
            { id: "b-dev", title: "bun run dev", started_at_ms: Date.now() - 95_000, entry: 9 },
            { id: "b-watch", title: "cargo watch -x test", started_at_ms: Date.now() - 41_000, entry: 10 },
          ],
        },
        {
          id: "s-idle",
          title: "Diff Worker & Shiki 200+ Langs",
          agent: "codex",
          model: "codex-5-3",
          effort: "high",
          project: "p1",
          pull_request: { number: 28, url: "https://github.com/minocorp/mino/pull/28", state: "merged" },
          status: "idle",
          is_unread: false,
          is_archived: false,
          is_pinned: false,
          queued: [],
          updated_at_ms: Date.now() - 360_000,
          context: { used_tokens: 251_000, window_tokens: 272_000 },
          background: [{ id: "b-bench", title: "bun run bench", started_at_ms: Date.now() - 370_000, entry: 22 }],
        },
        {
          id: "s-done",
          title: "Keep the Composer Draft",
          agent: "claude",
          model: "opus-4-7",
          project: "p1",
          status: "idle",
          is_unread: false,
          is_archived: false,
          is_archive_suggested: true,
          is_pinned: false,
          queued: [],
          updated_at_ms: Date.now() - 420_000,
        },
      ],
    },
    {
      id: "remote-100.64.0.9",
      name: "linux-lab",
      os: "linux",
      isLocal: false,
      address: "100.64.0.9",
      state: "offline",
      seenAtMs: Date.now() - 7_200_000,
      status: null,
      settings: null,
      isUpdateWaiting: false,
      projects: [],
      agents: [],
      sessions: [
        {
          id: "s-offline",
          title: "Tailnet reconnect test",
          agent: "claude",
          model: "sonnet-4-6",
          status: "idle",
          is_unread: false,
          is_archived: false,
          is_pinned: false,
          queued: [],
          updated_at_ms: Date.now() - 7_200_000,
        },
      ],
    },
  ];
}

export function createMockSubagent(id: string): TranscriptEvent {
  return {
    kind: "snapshot",
    entries: [
      { id: 1, turn: 1, kind: "message", text: `Work on ${id} and report back.`, is_read: true },
      { id: 2, turn: 1, kind: "text", text: "Starting with the exposed channels." },
      { id: 3, turn: 1, kind: "step", action: "run", target: "rg ipcMain.handle", status: "done" },
      { id: 4, turn: 1, kind: "step", action: "read", target: "apps/desktop/src/preload/index.ts", status: "running" },
    ],
    turns: [{ id: 1, started_at_ms: Date.now() - 18_000 }],
  };
}

export function createMockTranscripts(): Map<string, TranscriptEvent> {
  return new Map<string, TranscriptEvent>([
    [
      "s-done",
      {
        kind: "snapshot",
        entries: [
          { id: 1, turn: 1, kind: "message", text: "Keep the draft when I switch sessions, then merge it.", is_read: true },
          { id: 2, turn: 1, kind: "text", text: "Drafts now stay with their session. Merged into `main`." },
        ],
        turns: [
          {
            id: 1,
            started_at_ms: Date.now() - 480_000,
            end: { at_ms: Date.now() - 420_000, outcome: { kind: "done" } },
            changes: [],
          },
        ],
        has_earlier: false,
      },
    ],
    [
      "s-running",
      {
        kind: "snapshot",
        entries: [
          {
            id: 1,
            turn: 1,
            kind: "message",
            text: "Wire CSWSH-safe WebSocket on `crates/mino/src/daemon/connection.rs` and build the Electron renderer.",
            is_read: true,
          },
          { id: 2, turn: 1, kind: "step", action: "read", target: "crates/mino/src/daemon/tailnet.rs", status: "done" },
          {
            id: 3,
            turn: 1,
            kind: "step",
            action: "edit",
            target: "crates/mino/src/daemon/connection.rs",
            status: "done",
            added: 34,
            removed: 2,
          },
          { id: 4, turn: 1, kind: "step", action: "run", target: "cargo test --workspace", status: "done" },
          {
            id: 5,
            turn: 1,
            kind: "text",
            text: [
              "Added protocol-peeking WebSocket support with strict `Origin` header rejection and verified all 179 Rust tests.",
              "",
              "```rust",
              "fn reject_origin_header(req: &HttpRequest, res: HttpResponse) -> Result<HttpResponse, ErrorResponse> {",
              '    if req.headers().contains_key("origin") {',
              "        return Err(forbidden());",
              "    }",
              "    Ok(res)",
              "}",
              "```",
              "",
              "The check runs at `connection.rs:120`.",
              "",
              "Inline math check: $O(1)$ DOM virtualization keeps viewport rows bounded.",
              "",
              "| Metric | Budget | Status |",
              "| --- | --- | --- |",
              "| Idle RSS | 220 MB | Pass |",
              "| Stress DOM | < 150 rows | Pass |",
            ].join("\n"),
          },
          {
            id: 6,
            turn: 2,
            kind: "step",
            action: "run",
            target: "playwright test e2e/stress.spec.ts",
            status: "running",
          },
          {
            id: 7,
            turn: 2,
            kind: "step",
            action: "use",
            target: "Audit IPC channels",
            status: "running",
            subagent: {
              id: "mock-audit",
              role: "Explore",
              started_at_ms: Date.now() - 18_000,
              doing: { action: "read", target: "apps/desktop/src/preload/index.ts" },
            },
          },
          {
            id: 8,
            turn: 2,
            kind: "step",
            action: "use",
            target: "Measure renderer memory",
            status: "running",
            subagent: {
              id: "mock-memory",
              started_at_ms: Date.now() - 11_000,
              doing: { action: "run", target: "bun run bench:memory" },
            },
          },
          {
            id: 9,
            turn: 2,
            kind: "step",
            action: "run",
            target: "bun run dev",
            status: "running",
            is_background: true,
          },
          {
            id: 10,
            turn: 2,
            kind: "step",
            action: "run",
            target: "cargo watch -x test",
            status: "running",
            is_background: true,
          },
        ],
        turns: [
          {
            id: 1,
            started_at_ms: Date.now() - 42_000,
            end: { at_ms: Date.now() - 24_000, outcome: { kind: "done" } },
            changes: MOCK_DIFFS.map((d) => ({ path: d.path, added: d.added, removed: d.removed })),
          },
          { id: 2, started_at_ms: Date.now() - 24_000 },
        ],
        has_earlier: false,
      },
    ],
    [
      "s-question",
      {
        kind: "snapshot",
        entries: [
          { id: 10, turn: 1, kind: "message", text: "Add sessions/archive and sessions/pin RPCs.", is_read: true },
          {
            id: 11,
            turn: 1,
            kind: "question",
            is_open: true,
            questions: [
              {
                text: "Should archived sessions be hidden from CLI `mino hosts` output too?",
                options: [
                  { label: "Inbox only", description: "Keep CLI complete" },
                  { label: "Hide everywhere", description: "Add --all flag" },
                ],
                is_multiple: false,
              },
            ],
          },
        ],
        turns: [{ id: 1, started_at_ms: Date.now() - 25_000 }],
        has_earlier: false,
      },
    ],
    [
      "s-idle",
      {
        kind: "snapshot",
        entries: [
          {
            id: 20,
            turn: 1,
            kind: "message",
            text: "Benchmark SQL, C++, and Rust highlighting in worker.",
            is_read: true,
          },
          {
            id: 21,
            turn: 1,
            kind: "text",
            text: "All 200+ VS Code languages load lazily in the Web Worker:\n\n```sql\nSELECT id, title FROM sessions WHERE is_archived = FALSE ORDER BY updated_at_ms DESC;\n```",
          },
          {
            id: 22,
            turn: 2,
            kind: "step",
            action: "run",
            target: "bun run bench",
            status: "running",
            is_background: true,
          },
          { id: 23, turn: 2, kind: "text", text: "The grammar cache is warm, so the benchmark is running now." },
        ],
        turns: [
          {
            id: 1,
            started_at_ms: Date.now() - 370_000,
            end: { at_ms: Date.now() - 360_000, outcome: { kind: "done" } },
            changes: [],
          },
          {
            id: 2,
            started_at_ms: Date.now() - 372_000,
            end: { at_ms: Date.now() - 360_000, outcome: { kind: "done" } },
            changes: [],
            woken_by: { title: "Warm the grammar cache", status: "done" },
          },
        ],
        has_earlier: false,
      },
    ],
  ]);
}
