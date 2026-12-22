import type { KnownHost } from "@mino/client";
import type {
  AgentCatalog,
  FileDiff,
  Folder,
  MachineSettings,
  MethodMap,
  MethodName,
  Session,
  Status,
  Terminal,
  TranscriptEvent,
} from "@mino/proto";
import type { DiagnosticsInfo, MinoBridgeApi } from "../../preload/index";

const MOCK_AGENTS: AgentCatalog[] = [
  {
    agent: "claude",
    name: "Claude Code",
    models: [
      { id: "opus-4-7", name: "Opus 4.7", efforts: ["low", "medium", "high", "max"], default_effort: "high", is_default: true },
      { id: "sonnet-4-6", name: "Sonnet 4.6", efforts: ["low", "medium", "high"], default_effort: "medium", is_default: false },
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
      { id: "codex-5-3", name: "Codex 5.3", efforts: ["medium", "high", "xhigh"], default_effort: "high", is_default: true },
    ],
    commands: [{ name: "diff", description: "Inspect working tree diff" }],
  },
];

const MOCK_DIFFS: FileDiff[] = [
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
      "+    if req.headers().contains_key(\"origin\") {",
      "+        return Err(forbidden(\"browser origins are not allowed\"));",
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

export function createMockBridge(): MinoBridgeApi & { seedStress: (sessions: number, turns: number) => void } {
  let hosts: KnownHost[] = [
    {
      id: "local",
      name: "Mac Studio",
      os: "darwin",
      isLocal: true,
      state: "connected",
      seenAtMs: Date.now(),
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
        },
        {
          id: "s-idle",
          title: "Diff Worker & Shiki 200+ Langs",
          agent: "codex",
          model: "codex-5-3",
          effort: "high",
          project: "p1",
          status: "idle",
          is_unread: false,
          is_archived: false,
          is_pinned: false,
          queued: [],
          updated_at_ms: Date.now() - 360_000,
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

  const hostListeners = new Set<(h: KnownHost[]) => void>();
  const sessionListeners = new Map<string, Set<(ev: TranscriptEvent) => void>>();
  const transcripts = new Map<string, TranscriptEvent>();
  const terminals = new Map<string, Terminal[]>();
  const mockSettings: MachineSettings = { keep_awake: true, start_at_login: false };

  transcripts.set("s-running", {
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
      { id: 3, turn: 1, kind: "step", action: "edit", target: "crates/mino/src/daemon/connection.rs", status: "done", added: 34, removed: 2 },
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
          "Inline math check: $O(1)$ DOM virtualization keeps viewport rows bounded.",
          "",
          "| Metric | Budget | Status |",
          "| --- | --- | --- |",
          "| Idle RSS | 220 MB | Pass |",
          "| Stress DOM | < 150 rows | Pass |",
        ].join("\n"),
      },
      { id: 6, turn: 2, kind: "step", action: "run", target: "playwright test e2e/stress.spec.ts", status: "running" },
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
  });

  transcripts.set("s-question", {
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
  });

  transcripts.set("s-idle", {
    kind: "snapshot",
    entries: [
      { id: 20, turn: 1, kind: "message", text: "Benchmark SQL, C++, and Rust highlighting in worker.", is_read: true },
      {
        id: 21,
        turn: 1,
        kind: "text",
        text: "All 200+ VS Code languages load lazily in the Web Worker:\n\n```sql\nSELECT id, title FROM sessions WHERE is_archived = FALSE ORDER BY updated_at_ms DESC;\n```",
      },
    ],
    turns: [
      {
        id: 1,
        started_at_ms: Date.now() - 370_000,
        end: { at_ms: Date.now() - 360_000, outcome: { kind: "done" } },
        changes: [],
      },
    ],
    has_earlier: false,
  });

  const emitHosts = () => {
    const snap = hosts.map((h) => ({ ...h, sessions: [...h.sessions], projects: [...h.projects] }));
    for (const l of hostListeners) l(snap);
  };

  const findSession = (id: string): Session | undefined => {
    for (const h of hosts) {
      const s = h.sessions.find((x) => x.id === id);
      if (s) return s;
    }
    return undefined;
  };

  const emitTranscript = (sessionId: string, event: TranscriptEvent) => {
    const ls = sessionListeners.get(sessionId);
    if (!ls) return;
    for (const l of ls) l(event);
  };

  const seedStress = (sessionCount: number, turnCount: number) => {
    const local = hosts[0];
    const generated: Session[] = [];
    for (let i = 0; i < sessionCount; i++) {
      generated.push({
        id: `stress-${i}`,
        title: `Stress Session #${i + 1}`,
        agent: i % 2 === 0 ? "claude" : "codex",
        model: i % 2 === 0 ? "opus-4-7" : "codex-5-3",
        project: "p1",
        status: i === 0 ? "working" : i === 1 ? "question" : "idle",
        is_unread: i % 10 === 0,
        is_archived: false,
        is_pinned: i === 0,
        queued: [],
        updated_at_ms: Date.now() - i * 1000,
      });
    }
    local.sessions = generated;

    const entries: Extract<TranscriptEvent, { kind: "snapshot" }>["entries"] = [];
    const turns: Extract<TranscriptEvent, { kind: "snapshot" }>["turns"] = [];
    let eid = 1;
    for (let t = 1; t <= turnCount; t++) {
      turns.push({
        id: t,
        started_at_ms: Date.now() - (turnCount - t) * 2000,
        end: { at_ms: Date.now() - (turnCount - t) * 2000 + 1500, outcome: { kind: "done" } },
        changes: [],
      });
      entries.push({ id: eid++, turn: t, kind: "message", text: `Prompt turn ${t}`, is_read: true });
      entries.push({
        id: eid++,
        turn: t,
        kind: "text",
        text: `Response turn ${t}: verified virtualized rendering row stability across large transcripts.\n\n\`\`\`ts\nexport const turn_${t} = ${t};\n\`\`\``,
      });
    }
    transcripts.set("stress-0", { kind: "snapshot", entries, turns, has_earlier: false });
    emitHosts();
  };

  return {
    platform: "darwin",
    seedStress,
    snapshotHosts: async () => hosts.map((h) => ({ ...h })),
    onHosts: (listener) => {
      hostListeners.add(listener);
      listener(hosts.map((h) => ({ ...h })));
      return () => hostListeners.delete(listener);
    },
    addRemoteHost: async (address, name) => {
      const id = `remote-${address}`;
      hosts = [
        ...hosts,
        {
          id,
          name: name || address,
          os: "linux",
          isLocal: false,
          address,
          state: "connected",
          seenAtMs: Date.now(),
          projects: [],
          sessions: [],
          agents: MOCK_AGENTS,
        },
      ];
      emitHosts();
      return id;
    },
    removeRemoteHost: async (hostId) => {
      hosts = hosts.filter((h) => h.id !== hostId);
      emitHosts();
    },
    machineStatus: async () => ({
      status: {
        version: "0.1.0-mock",
        pid: 4242,
        started_at_secs: Math.floor(Date.now() / 1000) - 3600,
        clients: 1,
        tailscale: { state: "serving", owners: ["mino@minocorp.ai"], addresses: ["100.64.0.2"] },
        is_isolated: true,
      } satisfies Status,
      settings: mockSettings,
      logFile: "/tmp/mino-mock/logs/daemon.log",
    }),
    startLocalDaemon: async () => {},
    restartLocalDaemon: async () => {},

    rpc: async <M extends MethodName>(
      _hostId: string,
      method: M,
      params: MethodMap[M]["params"],
    ): Promise<MethodMap[M]["output"]> => {
      switch (method) {
        case "sessions/start": {
          const p = params as MethodMap["sessions/start"]["params"];
          const id = `s-${Date.now()}`;
          const created: Session = {
            id,
            title: p.text.slice(0, 48) || "New Session",
            agent: p.agent,
            model: p.model,
            effort: p.effort,
            project: p.project,
            status: "idle",
            is_unread: false,
            is_archived: false,
            is_pinned: false,
            queued: [],
            updated_at_ms: Date.now(),
          };
          hosts[0].sessions.unshift(created);
          transcripts.set(id, {
            kind: "snapshot",
            entries: [
              { id: 1, turn: 1, kind: "message", text: p.text, attachments: p.attachments, is_read: true },
              { id: 2, turn: 1, kind: "text", text: `Started session with \`${p.model}\` on mock daemon.` },
            ],
            turns: [{ id: 1, started_at_ms: Date.now(), end: { at_ms: Date.now(), outcome: { kind: "done" } }, changes: [] }],
            has_earlier: false,
          });
          emitHosts();
          return created as MethodMap[M]["output"];
        }
        case "sessions/send": {
          const p = params as MethodMap["sessions/send"]["params"];
          const s = findSession(p.id);
          if (s) {
            if (p.delivery === "queue" && s.status === "working") {
              s.queued = [
                ...(s.queued ?? []),
                { id: `q-${Date.now()}`, model: p.model, effort: p.effort, text: p.text, attachments: p.attachments },
              ];
              emitHosts();
              return null as MethodMap[M]["output"];
            }
            const entryId = Date.now();
            emitTranscript(p.id, {
              kind: "entry",
              entry: { id: entryId, turn: 3, kind: "message", text: p.text, attachments: p.attachments, is_read: true },
            });
            emitTranscript(p.id, {
              kind: "entry",
              entry: { id: entryId + 1, turn: 3, kind: "text", text: `Received: ${p.text}` },
            });
            s.status = "idle";
            s.updated_at_ms = Date.now();
            emitHosts();
          }
          return null as MethodMap[M]["output"];
        }
        case "sessions/answer": {
          const p = params as MethodMap["sessions/answer"]["params"];
          const s = findSession(p.id);
          if (s) {
            s.status = "idle";
            s.is_unread = false;
            emitTranscript(p.id, {
              kind: "entry",
              entry: {
                id: p.entry,
                turn: 1,
                kind: "question",
                is_open: false,
                questions: [{ text: "Answered question", options: [], is_multiple: false }],
                answers: p.answers,
              },
            });
            emitHosts();
          }
          return null as MethodMap[M]["output"];
        }
        case "sessions/stop": {
          const p = params as MethodMap["sessions/stop"]["params"];
          const s = findSession(p.id);
          if (s) {
            s.status = "idle";
            emitHosts();
          }
          return { text: "" } as MethodMap[M]["output"];
        }
        case "sessions/archive": {
          const p = params as MethodMap["sessions/archive"]["params"];
          const s = findSession(p.id);
          if (s) {
            s.is_archived = p.archived;
            if (p.archived) s.is_pinned = false;
            emitHosts();
          }
          return null as MethodMap[M]["output"];
        }
        case "sessions/pin": {
          const p = params as MethodMap["sessions/pin"]["params"];
          const s = findSession(p.id);
          if (s) {
            s.is_pinned = p.pinned;
            if (p.pinned) s.is_archived = false;
            emitHosts();
          }
          return null as MethodMap[M]["output"];
        }
        case "sessions/read": {
          const p = params as MethodMap["sessions/read"]["params"];
          const s = findSession(p.id);
          if (s) {
            s.is_unread = false;
            emitHosts();
          }
          return null as MethodMap[M]["output"];
        }
        case "sessions/unread": {
          const p = params as MethodMap["sessions/unread"]["params"];
          const s = findSession(p.id);
          if (s) {
            s.is_unread = p.unread;
            emitHosts();
          }
          return null as MethodMap[M]["output"];
        }
        case "sessions/rename": {
          const p = params as MethodMap["sessions/rename"]["params"];
          const s = findSession(p.id);
          if (s) {
            s.title = p.title;
            emitHosts();
          }
          return null as MethodMap[M]["output"];
        }
        case "sessions/delete": {
          const p = params as MethodMap["sessions/delete"]["params"];
          for (const h of hosts) {
            h.sessions = h.sessions.filter((s) => s.id !== p.id);
          }
          emitHosts();
          return {} as MethodMap[M]["output"];
        }
        case "sessions/queue/cancel": {
          const p = params as MethodMap["sessions/queue/cancel"]["params"];
          const s = findSession(p.id);
          if (s) {
            s.queued = (s.queued ?? []).filter((q) => q.id !== p.queued_id);
            emitHosts();
          }
          return null as MethodMap[M]["output"];
        }
        case "sessions/queue/edit": {
          const p = params as MethodMap["sessions/queue/edit"]["params"];
          const s = findSession(p.id);
          if (s) {
            s.queued = (s.queued ?? []).map((q) =>
              q.id === p.queued_id ? { ...q, text: p.text, attachments: p.attachments } : q,
            );
            emitHosts();
          }
          return null as MethodMap[M]["output"];
        }
        case "sessions/uncommitted":
        case "sessions/changes":
          return MOCK_DIFFS as MethodMap[M]["output"];
        case "sessions/revert":
          return null as MethodMap[M]["output"];
        case "sessions/step":
          return "$ cargo test --workspace\ntest result: ok. 179 passed; 0 failed;" as MethodMap[M]["output"];
        case "agents/list":
          return MOCK_AGENTS as MethodMap[M]["output"];
        case "files/search": {
          const q = ((params as MethodMap["files/search"]["params"]).query || "").toLowerCase();
          const pool = [
            "crates/mino/src/daemon/connection.rs",
            "crates/mino/src/daemon/tailnet.rs",
            "crates/mino-proto/src/session.rs",
            "packages/client/src/inbox.ts",
            "packages/state/src/index.ts",
            "apps/desktop/src/renderer/features/composer/Composer.tsx",
          ];
          return pool
            .filter((p) => p.toLowerCase().includes(q))
            .map((p) => ({ path: p, is_folder: false })) as MethodMap[M]["output"];
        }
        case "projects/branches":
          return ["main", "feat/electron-desktop", "fix/cswsh-origin"] as MethodMap[M]["output"];
        case "folders/list":
          return {
            path: "/Users/mino/workspace",
            label: "workspace",
            parent: "/Users/mino",
            is_home: false,
            folders: [
              { name: "mino", path: "/Users/mino/workspace/minocorp/mino", is_git: true },
              { name: "docs", path: "/Users/mino/workspace/docs", is_git: false },
            ],
          } satisfies Folder as MethodMap[M]["output"];
        case "terminals/list": {
          const sid = (params as MethodMap["terminals/list"]["params"]).session;
          return (terminals.get(sid) ?? []) as MethodMap[M]["output"];
        }
        case "terminals/open": {
          const p = params as MethodMap["terminals/open"]["params"];
          const list = terminals.get(p.session) ?? [];
          const term: Terminal = { id: `t-${Date.now()}`, session: p.session, number: list.length + 1 };
          terminals.set(p.session, [...list, term]);
          return term as MethodMap[M]["output"];
        }
        case "terminals/close":
        case "terminals/write":
        case "terminals/resize":
          return null as MethodMap[M]["output"];
        case "uploads/add": {
          const p = params as MethodMap["uploads/add"]["params"];
          return { id: `up-${Date.now()}`, name: p.name, media_type: p.media_type } as MethodMap[M]["output"];
        }
        case "settings/update": {
          const p = params as MethodMap["settings/update"]["params"];
          if (p.keep_awake !== undefined && p.keep_awake !== null) mockSettings.keep_awake = p.keep_awake;
          if (p.start_at_login !== undefined && p.start_at_login !== null) mockSettings.start_at_login = p.start_at_login;
          return { ...mockSettings } as MethodMap[M]["output"];
        }
        default:
          return null as MethodMap[M]["output"];
      }
    },

    subscribeSession: async (_hostId, sessionId, onEvent) => {
      let set = sessionListeners.get(sessionId);
      if (!set) {
        set = new Set();
        sessionListeners.set(sessionId, set);
      }
      set.add(onEvent as (ev: TranscriptEvent) => void);
      const snap = transcripts.get(sessionId) ?? { kind: "snapshot", entries: [], turns: [], has_earlier: false };
      onEvent(snap);
      return async () => {
        set?.delete(onEvent as (ev: TranscriptEvent) => void);
      };
    },

    subscribeTerminal: async (_hostId, _terminalId, onEvent) => {
      const encoder = new TextEncoder();
      onEvent({
        kind: "snapshot",
        bytes: encoder.encode("\x1b[32mmino\x1b[0m \x1b[90m~/workspace/mino\x1b[0m $ "),
      });
      return async () => {};
    },

    pickFolder: async () => "/Users/mino/workspace/minocorp/mino",
    openExternal: async () => {},
    openPath: async () => "",
    openInEditor: async () => {},
    newWindow: async () => {},
    setThemeBg: async () => {},
    onFullscreen: () => () => {},
    onCommand: () => () => {},
    onFocusSession: () => () => {},
    preview: {
      open: async () => {},
      navigate: async () => {},
      reload: async () => {},
      setBounds: async () => {},
      hide: async () => {},
      close: async () => {},
      screenshot: async () =>
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
      toggleDevTools: async () => {},
    },
    diagnostics: async (): Promise<DiagnosticsInfo> => ({
      webContentsCount: 1,
      previewCount: 0,
      rssBytes: 210 * 1024 * 1024,
      isMock: true,
    }),
  };
}
