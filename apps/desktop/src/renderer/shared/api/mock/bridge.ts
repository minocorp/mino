import type { KnownHost } from "@mino/client";
import type {
  FileContent,
  FileDiff,
  FileList,
  Folder,
  Host,
  MethodMap,
  MethodName,
  Session,
  TailscaleStatus,
  Terminal,
  TranscriptEvent,
} from "@mino/proto";

import type { DiagnosticsInfo, MinoBridgeApi } from "../../../../preload/index";
import {
  createMockHosts,
  createMockSubagent,
  createMockTranscripts,
  MOCK_AGENTS,
  MOCK_DIFFS,
  MOCK_FILES,
  MOCK_SERVING,
} from "./fixtures";

const MOCK_IMAGE =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";

export function createMockBridge(): MinoBridgeApi & { seedStress: (sessions: number, turns: number) => void } {
  let hosts = createMockHosts();

  const hostListeners = new Set<(h: KnownHost[]) => void>();
  const sessionListeners = new Map<string, Set<(ev: TranscriptEvent) => void>>();
  const transcripts = createMockTranscripts();
  const terminals = new Map<string, Terminal[]>();
  const uncommittedDiffs = new Map<string, FileDiff[]>();

  const getUncommittedDiffs = (sessionId: string): FileDiff[] => {
    let diffs = uncommittedDiffs.get(sessionId);
    if (!diffs) {
      diffs = [...MOCK_DIFFS];
      uncommittedDiffs.set(sessionId, diffs);
    }
    return diffs;
  };

  const emitHosts = () => {
    const snap = hosts.map((h) => ({ ...h, sessions: [...h.sessions], projects: [...h.projects] }));
    for (const l of hostListeners) l(snap);
  };

  const setTailscale = (tailscale: TailscaleStatus): TailscaleStatus => {
    const [local] = hosts;
    if (local.status) local.status = { ...local.status, tailscale };
    emitHosts();
    return tailscale;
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
    zoomFactor: () => 1,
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
          status: null,
          settings: null,
          isUpdateWaiting: false,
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
    startLocalDaemon: async () => {},
    restartLocalDaemon: async () => {},
    restartIdleDaemon: async () => {},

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
            turns: [
              { id: 1, started_at_ms: Date.now(), end: { at_ms: Date.now(), outcome: { kind: "done" } }, changes: [] },
            ],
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
            s.is_archive_suggested = false;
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
        case "sessions/background/stop": {
          const p = params as MethodMap["sessions/background/stop"]["params"];
          const s = findSession(p.id);
          if (s) {
            s.background = (s.background ?? []).filter(({ id }) => id !== p.task);
            emitHosts();
          }
          return null as MethodMap[M]["output"];
        }
        case "sessions/archive": {
          const p = params as MethodMap["sessions/archive"]["params"];
          const s = findSession(p.id);
          if (s) {
            s.is_archived = p.archived;
            if (p.archived) s.is_archive_suggested = false;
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
        case "sessions/uncommitted": {
          const p = params as MethodMap["sessions/uncommitted"]["params"];
          return [...getUncommittedDiffs(p.id)] as MethodMap[M]["output"];
        }
        case "sessions/changes":
          return MOCK_DIFFS as MethodMap[M]["output"];
        case "sessions/revert": {
          const p = params as MethodMap["sessions/revert"]["params"];
          const reverted = new Set(p.paths);
          uncommittedDiffs.set(
            p.id,
            getUncommittedDiffs(p.id).filter((diff) => !reverted.has(diff.path)),
          );
          return null as MethodMap[M]["output"];
        }
        case "sessions/undo/preview":
          return {
            restored: ["crates/mino/src/daemon/connection.rs"],
            kept: ["README.md"],
          } as MethodMap[M]["output"];
        case "sessions/step":
          return "$ cargo test --workspace\ntest result: ok. 179 passed; 0 failed;" as MethodMap[M]["output"];
        case "hosts/list":
          return [
            {
              node: "n-mac",
              name: "mac",
              os: "macOS",
              self: true,
              endpoints: [{ kind: "tailnet", address: "100.64.0.2" }],
            },
          ] satisfies Host[] as MethodMap[M]["output"];
        case "agents/list":
          return MOCK_AGENTS as MethodMap[M]["output"];
        case "files/search": {
          const q = ((params as MethodMap["files/search"]["params"]).query || "").toLowerCase();
          return Object.keys(MOCK_FILES)
            .filter((p) => p.toLowerCase().includes(q))
            .map((p) => ({ path: p, is_folder: false })) as MethodMap[M]["output"];
        }
        case "files/list":
          return {
            folder: "/Users/mino/workspace/minocorp/mino",
            paths: Object.keys(MOCK_FILES),
            is_truncated: false,
          } satisfies FileList as MethodMap[M]["output"];
        case "files/read": {
          const text = MOCK_FILES[(params as MethodMap["files/read"]["params"]).path];
          const content: FileContent =
            text === undefined ? { kind: "unavailable", reason: "missing" } : { kind: "text", text };
          return content as MethodMap[M]["output"];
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
          return { id: crypto.randomUUID(), name: p.name, media_type: p.media_type } as MethodMap[M]["output"];
        }
        case "uploads/read":
          return MOCK_IMAGE as MethodMap[M]["output"];
        case "settings/update": {
          const { keep_awake, start_at_login } = params as MethodMap["settings/update"]["params"];
          const [local] = hosts;
          const current = local.settings ?? { keep_awake: true, start_at_login: false };
          local.settings = {
            keep_awake: keep_awake ?? current.keep_awake,
            start_at_login: start_at_login ?? current.start_at_login,
          };
          emitHosts();
          return local.settings as MethodMap[M]["output"];
        }
        case "tailscale/enable":
          return setTailscale(MOCK_SERVING) as MethodMap[M]["output"];
        case "tailscale/disable":
          return setTailscale({ state: "off", owners: [], addresses: [] }) as MethodMap[M]["output"];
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

    subscribeSubagent: async (_hostId, { id }, onEvent) => {
      onEvent(createMockSubagent(id));
      return async () => {};
    },

    subscribeTerminal: async (_hostId, _terminalId, onEvent) => {
      const encoder = new TextEncoder();
      onEvent({
        kind: "snapshot",
        bytes: encoder.encode("\x1b[32mmino\x1b[0m \x1b[90m~/workspace/mino\x1b[0m $ "),
      });
      return async () => {};
    },

    pathForFile: (file) => `/Users/mino/${file.name}`,
    pickFolder: async () => "/Users/mino/workspace/minocorp/mino",
    imageAsJpeg: async () => null,
    downloadImage: async () => {
      throw new Error("Not available in the mock.");
    },
    openTailscale: async () => {},
    openExternal: async () => {},
    openLogFile: async () => "",
    openInEditor: async () => {},
    setNotificationPreferences: async () => {},
    setView: async () => {},
    updateState: async () => ({ kind: "current" }),
    onUpdate: () => () => {},
    checkForUpdates: async () => {},
    installUpdate: async () => {},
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
      screenshot: async () => MOCK_IMAGE,
      toggleDevTools: async () => {},
    },
    diagnostics: async (): Promise<DiagnosticsInfo> => ({
      version: "0.0.0-mock",
      webContentsCount: 1,
      previewCount: 0,
      rssBytes: 210 * 1024 * 1024,
      isMock: true,
    }),
  };
}
