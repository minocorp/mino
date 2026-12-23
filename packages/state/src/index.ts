import { createStore } from "zustand/vanilla";
import type { Draft, ModelChoice, Session, Terminal, TranscriptEvent } from "@mino/proto";
import {
  applyTranscriptEvent,
  buildInbox,
  createTranscript,
  type InboxSection,
  type KnownHost,
  OutlineBuilder,
  prependHistory,
  type TranscriptState,
  type TurnOutline,
} from "@mino/client";

export type Route = { kind: "newSession" } | { kind: "session"; host: string; sessionId: string };

export interface Place {
  host: string;
  project: string | null;
}

export const SIDEBAR_WIDTH = { min: 212, max: 340, initial: 240 };
export const PANEL_WIDTH = { min: 280, max: 860, initial: 420 };

export interface ComposerDraft extends Draft {
  document?: Record<string, unknown>;
}

export type GroupBy = "status" | "project" | "host" | "none";
export type SortBy = "updated" | "name";
export type ViewDensity = "summary" | "normal" | "verbose";
export type ThemePreference = "system" | "light" | "dark";
export type DiffViewMode = "unified" | "split";

export interface InlineReviewComment {
  id: string;
  file: string;
  line: number;
  endLine?: number;
  side: "old" | "new";
  text: string;
  createdAtMs: number;
}

export interface FileSpot {
  path: string;
  line: number | null;
}

export interface PanelTab {
  id: string;
  kind: "review" | "files" | "terminal" | "preview";
  label: string;
  terminalId?: string;
  terminalNumber?: number;
  previewUrl?: string;
  turn?: number | null;
  path?: string | null;
  fileQuery?: string;
  fileTrail?: FileSpot[];
}

export interface SessionPanelState {
  isOpen: boolean;
  tabs: PanelTab[];
  activeTabId: string;
}

export interface SessionCacheEntry {
  key: string;
  transcript: TranscriptState;
  builder: OutlineBuilder;
  turns: TurnOutline[];
  hasEarlier: boolean;
  lastVisitedAt: number;
}

const MAX_HYDRATED_SESSIONS = 3;
const MAX_REMEMBERED_PANELS = 100;
const MAX_FILE_TRAIL = 20;
const DEFAULT_REVIEW_TAB: PanelTab = { id: "review", kind: "review", label: "Changes", turn: null, path: null };
const FILES_TAB: PanelTab = { id: "files", kind: "files", label: "Files" };

export function defaultClosedPanel(): SessionPanelState {
  return { isOpen: false, tabs: [DEFAULT_REVIEW_TAB], activeTabId: "review" };
}

export interface MinoStoreState {
  hosts: KnownHost[];
  route: Route;
  history: Route[];
  historyIndex: number;

  place: Place;
  lastChoice: ModelChoice | null;
  sidebarShown: boolean;
  sidebarWidth: number;
  panelWidth: number;

  groupBy: GroupBy;
  sortBy: SortBy;
  showArchived: boolean;
  collapsedGroups: Record<string, boolean>;
  density: ViewDensity;
  theme: ThemePreference;
  highContrast: boolean;
  externalEditor: "cursor" | "vscode" | "zed" | "finder";
  notifyOnQuestion: boolean;
  notifyOnFailed: boolean;
  notifyOnFinished: boolean;

  hydratedSessions: Record<string, SessionCacheEntry>;
  drafts: Record<string, ComposerDraft>;
  draftChoices: Record<string, ModelChoice>;
  reviewComments: Record<string, InlineReviewComment[]>;
  diffMode: DiffViewMode;
  diffTurnFilter: number | null;
  diffFocusPath: string | null;

  sessionPanels: Record<string, SessionPanelState>;
  panelOrder: string[];
  panelOpen: boolean;
  panelMaximized: boolean;
  panelTabs: PanelTab[];
  activePanelTabId: string;

  renamingKey: string | null;

  setHosts: (hosts: KnownHost[]) => void;
  navigate: (route: Route) => void;
  goBack: () => void;
  goForward: () => void;
  jumpToNextNeeded: () => Session | null;
  startBeside: (host: string, project: string | null) => void;

  setPlace: (place: Place) => void;
  setLastChoice: (choice: ModelChoice | null) => void;
  setSidebarShown: (shown: boolean) => void;
  setSidebarWidth: (width: number) => void;
  setPanelWidth: (width: number) => void;
  setRenamingKey: (key: string | null) => void;

  setGroupBy: (groupBy: GroupBy) => void;
  setSortBy: (sortBy: SortBy) => void;
  setShowArchived: (show: boolean) => void;
  toggleGroupCollapsed: (groupKey: string) => void;
  setDensity: (density: ViewDensity) => void;
  setTheme: (theme: ThemePreference) => void;
  setHighContrast: (enabled: boolean) => void;
  setExternalEditor: (editor: "cursor" | "vscode" | "zed" | "finder") => void;
  setNotificationPref: (key: "notifyOnQuestion" | "notifyOnFailed" | "notifyOnFinished", value: boolean) => void;

  applyTranscript: (host: string, sessionId: string, event: TranscriptEvent) => void;
  applyHistory: (host: string, sessionId: string, history: Parameters<typeof prependHistory>[1]) => void;
  evictSessionCache: (keepKey: string) => void;

  setDraft: (key: string, draft: ComposerDraft) => void;
  giveBackDraft: (key: string, draft: Draft) => void;
  clearDraft: (key: string) => void;
  setDraftChoice: (key: string, choice: ModelChoice | null) => void;

  setDiffMode: (mode: DiffViewMode) => void;
  setDiffTurnFilter: (turn: number | null) => void;
  focusDiffFile: (path: string | null, turn?: number | null) => void;
  stopReviewing: () => void;
  addReviewComment: (sessionKey: string, comment: Omit<InlineReviewComment, "id" | "createdAtMs">) => void;
  removeReviewComment: (sessionKey: string, commentId: string) => void;
  clearReviewComments: (sessionKey: string) => void;

  setPanelOpen: (open: boolean) => void;
  setPanelMaximized: (maximized: boolean) => void;
  setActivePanelTab: (tabId: string) => void;
  openPanelTab: (tab: PanelTab) => void;
  openFilesTab: () => void;
  showFileList: (query?: string) => void;
  openFile: (spot: FileSpot) => void;
  leaveFile: () => void;
  setPreviewUrl: (tabId: string, previewUrl: string) => void;
  closePanelTab: (tabId: string) => void;
  syncTerminalsForSession: (sKey: string, terminals: Terminal[]) => void;
  dropTerminalTab: (sKey: string, terminalId: string) => void;
}

export function sessionKey(host: string, sessionId: string): string {
  return `${host}::${sessionId}`;
}

export function routeSessionKey(route: Route): string {
  return route.kind === "session" ? sessionKey(route.host, route.sessionId) : "global";
}

export function formatReviewPacket(comments: InlineReviewComment[]): string {
  if (comments.length === 0) return "";
  const lines = comments.map((c) => {
    const range = c.endLine && c.endLine !== c.line ? `${c.line}-${c.endLine}` : `${c.line}`;
    return `- \`${c.file}:${range}\`: ${c.text}`;
  });
  return `Please address these review comments:\n\n${lines.join("\n")}`;
}

export function selectInbox(state: Pick<MinoStoreState, "hosts" | "showArchived">): InboxSection[] {
  return buildInbox(state.hosts, state.showArchived);
}

function getPanelFor(state: Pick<MinoStoreState, "sessionPanels">, key: string): SessionPanelState {
  return state.sessionPanels[key] ?? defaultClosedPanel();
}

function updatePanelMap(
  state: MinoStoreState,
  key: string,
  next: SessionPanelState,
): Pick<
  MinoStoreState,
  "sessionPanels" | "panelOrder" | "panelOpen" | "panelTabs" | "activePanelTabId" | "panelMaximized"
> {
  const order = state.panelOrder.filter((k) => k !== key);
  order.push(key);
  const panels = { ...state.sessionPanels, [key]: next };
  while (order.length > MAX_REMEMBERED_PANELS) {
    const oldest = order.shift();
    if (oldest) delete panels[oldest];
  }
  const activeKey = routeSessionKey(state.route);
  const isCurrent = key === activeKey;
  return {
    sessionPanels: panels,
    panelOrder: order,
    panelOpen: isCurrent ? next.isOpen : state.panelOpen,
    panelTabs: isCurrent ? next.tabs : state.panelTabs,
    activePanelTabId: isCurrent ? next.activeTabId : state.activePanelTabId,
    panelMaximized: isCurrent ? (next.isOpen ? state.panelMaximized : false) : state.panelMaximized,
  };
}

function updateFilesTab(state: MinoStoreState, update: (tab: PanelTab) => Partial<PanelTab>) {
  const key = routeSessionKey(state.route);
  const { tabs } = getPanelFor(state, key);
  const current = tabs.find((tab) => tab.kind === "files") ?? FILES_TAB;
  const next = { ...current, ...update(current) };
  return updatePanelMap(state, key, {
    isOpen: true,
    tabs: tabs.includes(current) ? tabs.map((tab) => (tab === current ? next : tab)) : [...tabs, next],
    activeTabId: FILES_TAB.id,
  });
}

export function createMinoStore() {
  return createStore<MinoStoreState>((set, get) => ({
    hosts: [],
    route: { kind: "newSession" },
    history: [{ kind: "newSession" }],
    historyIndex: 0,

    place: { host: "local", project: null },
    lastChoice: null,
    sidebarShown: true,
    sidebarWidth: SIDEBAR_WIDTH.initial,
    panelWidth: PANEL_WIDTH.initial,

    groupBy: "status",
    sortBy: "updated",
    showArchived: false,
    collapsedGroups: {},
    density: "summary",
    theme: "system",
    highContrast: false,
    externalEditor: "cursor",
    notifyOnQuestion: true,
    notifyOnFailed: true,
    notifyOnFinished: true,

    hydratedSessions: {},
    drafts: {},
    draftChoices: {},
    reviewComments: {},
    diffMode: "unified",
    diffTurnFilter: null,
    diffFocusPath: null,

    sessionPanels: {},
    panelOrder: [],
    panelOpen: false,
    panelMaximized: false,
    panelTabs: [DEFAULT_REVIEW_TAB],
    activePanelTabId: "review",

    renamingKey: null,

    setHosts: (hosts) => set({ hosts }),

    navigate: (route) => {
      const state = get();
      const current = state.route;
      if (
        current.kind === route.kind &&
        (current.kind === "newSession" ||
          (route.kind === "session" && current.host === route.host && current.sessionId === route.sessionId))
      ) {
        return;
      }
      const nextHistory = state.history.slice(0, state.historyIndex + 1);
      nextHistory.push(route);
      if (nextHistory.length > 50) nextHistory.shift();
      const key = routeSessionKey(route);
      const panel = route.kind === "session" ? getPanelFor(state, key) : defaultClosedPanel();
      const reviewTab = panel.tabs.find((t) => t.kind === "review");
      set({
        route,
        history: nextHistory,
        historyIndex: nextHistory.length - 1,
        panelOpen: panel.isOpen,
        panelTabs: panel.tabs,
        activePanelTabId: panel.activeTabId,
        panelMaximized: false,
        diffTurnFilter: reviewTab?.turn ?? null,
        diffFocusPath: reviewTab?.path ?? null,
      });
      if (route.kind === "session") {
        get().evictSessionCache(key);
      }
    },

    goBack: () => {
      const state = get();
      if (state.historyIndex <= 0) return;
      const idx = state.historyIndex - 1;
      const route = state.history[idx];
      const key = routeSessionKey(route);
      const panel = route.kind === "session" ? getPanelFor(state, key) : defaultClosedPanel();
      set({
        historyIndex: idx,
        route,
        panelOpen: panel.isOpen,
        panelTabs: panel.tabs,
        activePanelTabId: panel.activeTabId,
        panelMaximized: false,
      });
    },

    goForward: () => {
      const state = get();
      if (state.historyIndex >= state.history.length - 1) return;
      const idx = state.historyIndex + 1;
      const route = state.history[idx];
      const key = routeSessionKey(route);
      const panel = route.kind === "session" ? getPanelFor(state, key) : defaultClosedPanel();
      set({
        historyIndex: idx,
        route,
        panelOpen: panel.isOpen,
        panelTabs: panel.tabs,
        activePanelTabId: panel.activeTabId,
        panelMaximized: false,
      });
    },

    jumpToNextNeeded: () => {
      const state = get();
      const sections = buildInbox(state.hosts, false);
      const needs = sections.find((s) => s.attention === "needs_you")?.items ?? [];
      if (needs.length === 0) return null;
      const currentId = state.route.kind === "session" ? state.route.sessionId : null;
      const next = needs.find((item) => item.session.id !== currentId) ?? needs[0];
      get().navigate({ kind: "session", host: next.host, sessionId: next.session.id });
      return next.session;
    },

    startBeside: (host, project) => {
      set({ place: { host, project } });
      get().navigate({ kind: "newSession" });
    },

    setPlace: (place) => set({ place }),
    setLastChoice: (lastChoice) => set({ lastChoice }),
    setSidebarShown: (sidebarShown) => set({ sidebarShown }),
    setSidebarWidth: (width) =>
      set({ sidebarWidth: Math.round(Math.max(SIDEBAR_WIDTH.min, Math.min(SIDEBAR_WIDTH.max, width))) }),
    setPanelWidth: (width) =>
      set({ panelWidth: Math.round(Math.max(PANEL_WIDTH.min, Math.min(PANEL_WIDTH.max, width))) }),
    setRenamingKey: (renamingKey) => set({ renamingKey }),

    setGroupBy: (groupBy) => set({ groupBy }),
    setSortBy: (sortBy) => set({ sortBy }),
    setShowArchived: (showArchived) => set({ showArchived }),
    toggleGroupCollapsed: (groupKey) =>
      set((s) => ({
        collapsedGroups: {
          ...s.collapsedGroups,
          [groupKey]: !s.collapsedGroups[groupKey],
        },
      })),
    setDensity: (density) => set({ density }),
    setTheme: (theme) => set({ theme }),
    setHighContrast: (highContrast) => set({ highContrast }),
    setExternalEditor: (externalEditor) => set({ externalEditor }),
    setNotificationPref: (key, value) => set({ [key]: value }),

    applyTranscript: (host, sessionId, event) => {
      const key = sessionKey(host, sessionId);
      set((state) => {
        const existing = state.hydratedSessions[key];
        const transcript = existing ? existing.transcript : createTranscript();
        const builder = existing ? existing.builder : new OutlineBuilder();
        const changed = applyTranscriptEvent(transcript, event);
        builder.update(transcript, changed);
        const nextEntry: SessionCacheEntry = {
          key,
          transcript,
          builder,
          turns: builder.allTurns(),
          hasEarlier: transcript.hasEarlier,
          lastVisitedAt: Date.now(),
        };
        const updated = { ...state.hydratedSessions, [key]: nextEntry };
        return { hydratedSessions: pruneLru(updated, key) };
      });
    },

    applyHistory: (host, sessionId, history) => {
      const key = sessionKey(host, sessionId);
      set((state) => {
        const existing = state.hydratedSessions[key];
        if (!existing) return state;
        prependHistory(existing.transcript, history);
        existing.builder.update(existing.transcript, { kind: "all" });
        const nextEntry: SessionCacheEntry = {
          ...existing,
          turns: existing.builder.allTurns(),
          hasEarlier: existing.transcript.hasEarlier,
          lastVisitedAt: Date.now(),
        };
        return {
          hydratedSessions: { ...state.hydratedSessions, [key]: nextEntry },
        };
      });
    },

    evictSessionCache: (keepKey) =>
      set((state) => ({
        hydratedSessions: pruneLru(state.hydratedSessions, keepKey),
      })),

    setDraft: (key, draft) => set((state) => ({ drafts: { ...state.drafts, [key]: draft } })),

    giveBackDraft: (key, returned) =>
      set((state) => {
        const current = state.drafts[key];
        const text = [returned.text, current?.text ?? ""].filter((s) => s.trim().length > 0).join("\n\n");
        const attachments = [...(returned.attachments ?? []), ...(current?.attachments ?? [])];
        return { drafts: { ...state.drafts, [key]: { text, attachments } } };
      }),

    clearDraft: (key) =>
      set((state) => {
        if (!(key in state.drafts)) return state;
        const next = { ...state.drafts };
        delete next[key];
        return { drafts: next };
      }),

    setDraftChoice: (key, choice) =>
      set((state) => {
        const next = { ...state.draftChoices };
        if (choice) next[key] = choice;
        else delete next[key];
        return { draftChoices: next };
      }),

    setDiffMode: (diffMode) => set({ diffMode }),

    setDiffTurnFilter: (diffTurnFilter) =>
      set((state) => {
        const key = routeSessionKey(state.route);
        const current = getPanelFor(state, key);
        const tabs = current.tabs.map((t) => (t.kind === "review" ? { ...t, turn: diffTurnFilter, path: null } : t));
        return {
          diffTurnFilter,
          diffFocusPath: null,
          ...updatePanelMap(state, key, { ...current, tabs }),
        };
      }),

    focusDiffFile: (diffFocusPath, turn) =>
      set((state) => {
        const key = routeSessionKey(state.route);
        const current = getPanelFor(state, key);
        const nextTurn = turn !== undefined ? turn : state.diffTurnFilter;
        const hasReview = current.tabs.some((t) => t.kind === "review");
        const nextTab: PanelTab = {
          id: "review",
          kind: "review",
          label: "Changes",
          turn: nextTurn,
          path: diffFocusPath,
        };
        const tabs = hasReview
          ? current.tabs.map((t) => (t.kind === "review" ? nextTab : t))
          : [...current.tabs, nextTab];
        return {
          diffFocusPath,
          diffTurnFilter: nextTurn,
          ...updatePanelMap(state, key, { isOpen: true, tabs, activeTabId: "review" }),
        };
      }),

    stopReviewing: () =>
      set((state) => {
        const key = routeSessionKey(state.route);
        const current = getPanelFor(state, key);
        const wasReviewing = state.diffTurnFilter !== null;
        const tabs = current.tabs.map((t) => (t.kind === "review" ? DEFAULT_REVIEW_TAB : t));
        return {
          diffTurnFilter: null,
          diffFocusPath: null,
          ...updatePanelMap(state, key, { ...current, isOpen: current.isOpen && !wasReviewing, tabs }),
        };
      }),

    addReviewComment: (key, comment) =>
      set((state) => {
        const list = state.reviewComments[key] ?? [];
        const created: InlineReviewComment = {
          ...comment,
          id: `rc-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          createdAtMs: Date.now(),
        };
        return {
          reviewComments: { ...state.reviewComments, [key]: [...list, created] },
        };
      }),

    removeReviewComment: (key, commentId) =>
      set((state) => ({
        reviewComments: {
          ...state.reviewComments,
          [key]: (state.reviewComments[key] ?? []).filter((c) => c.id !== commentId),
        },
      })),

    clearReviewComments: (key) =>
      set((state) => {
        const next = { ...state.reviewComments };
        delete next[key];
        return { reviewComments: next };
      }),

    setPanelOpen: (open) =>
      set((state) => {
        const key = routeSessionKey(state.route);
        const current = getPanelFor(state, key);
        const tabs = current.tabs.length > 0 ? current.tabs : [DEFAULT_REVIEW_TAB];
        const activeTabId = tabs.some((t) => t.id === current.activeTabId) ? current.activeTabId : tabs[0].id;
        return updatePanelMap(state, key, { isOpen: open, tabs, activeTabId });
      }),

    setPanelMaximized: (panelMaximized) => set({ panelMaximized }),

    setActivePanelTab: (activeTabId) =>
      set((state) => {
        const key = routeSessionKey(state.route);
        const current = getPanelFor(state, key);
        return updatePanelMap(state, key, { ...current, isOpen: true, activeTabId });
      }),

    openPanelTab: (tab) =>
      set((state) => {
        const key = routeSessionKey(state.route);
        const current = getPanelFor(state, key);
        const exists = current.tabs.some((t) => t.id === tab.id);
        const tabs = exists ? current.tabs : [...current.tabs, tab];
        return updatePanelMap(state, key, { isOpen: true, tabs, activeTabId: tab.id });
      }),

    openFilesTab: () => set((state) => updateFilesTab(state, () => ({}))),

    showFileList: (fileQuery = "") => set((state) => updateFilesTab(state, () => ({ fileQuery, fileTrail: [] }))),

    openFile: (spot) =>
      set((state) =>
        updateFilesTab(state, ({ fileTrail = [] }) => {
          const earlier = fileTrail.at(-1)?.path === spot.path ? fileTrail.slice(0, -1) : fileTrail;
          return { fileTrail: [...earlier, spot].slice(-MAX_FILE_TRAIL) };
        }),
      ),

    leaveFile: () =>
      set((state) => updateFilesTab(state, ({ fileTrail = [] }) => ({ fileTrail: fileTrail.slice(0, -1) }))),

    setPreviewUrl: (tabId, previewUrl) =>
      set((state) => {
        const key = routeSessionKey(state.route);
        const current = getPanelFor(state, key);
        const tabs = current.tabs.map((tab) => (tab.id === tabId ? { ...tab, previewUrl } : tab));
        return updatePanelMap(state, key, { ...current, tabs });
      }),

    closePanelTab: (tabId) =>
      set((state) => {
        const key = routeSessionKey(state.route);
        const current = getPanelFor(state, key);
        const remaining = current.tabs.filter((t) => t.id !== tabId);
        if (remaining.length === 0) {
          return updatePanelMap(state, key, defaultClosedPanel());
        }
        const nextActive = current.activeTabId === tabId ? remaining[remaining.length - 1].id : current.activeTabId;
        return updatePanelMap(state, key, { ...current, tabs: remaining, activeTabId: nextActive });
      }),

    syncTerminalsForSession: (sKey, terminals) =>
      set((state) => {
        const current = getPanelFor(state, sKey);
        const aliveIds = new Set(terminals.map((t) => t.id));
        const keptTabs = current.tabs.filter(
          (t) => t.kind !== "terminal" || (t.terminalId && aliveIds.has(t.terminalId)),
        );
        const existingTermIds = new Set(keptTabs.filter((t) => t.kind === "terminal").map((t) => t.terminalId));
        for (const term of terminals) {
          if (!existingTermIds.has(term.id)) {
            keptTabs.push({
              id: `term-${term.id}`,
              kind: "terminal",
              label: `Terminal ${term.number}`,
              terminalId: term.id,
              terminalNumber: term.number,
            });
          }
        }
        const nextTabs = keptTabs.length > 0 ? keptTabs : [DEFAULT_REVIEW_TAB];
        const nextActive = nextTabs.some((t) => t.id === current.activeTabId) ? current.activeTabId : nextTabs[0].id;
        return updatePanelMap(state, sKey, { ...current, tabs: nextTabs, activeTabId: nextActive });
      }),

    dropTerminalTab: (sKey, terminalId) =>
      set((state) => {
        const current = getPanelFor(state, sKey);
        const tabId = `term-${terminalId}`;
        const remaining = current.tabs.filter((t) => t.id !== tabId);
        if (remaining.length === 0) {
          return updatePanelMap(state, sKey, defaultClosedPanel());
        }
        const nextActive = current.activeTabId === tabId ? remaining[remaining.length - 1].id : current.activeTabId;
        return updatePanelMap(state, sKey, { ...current, tabs: remaining, activeTabId: nextActive });
      }),
  }));
}

function pruneLru(map: Record<string, SessionCacheEntry>, pinnedKey: string): Record<string, SessionCacheEntry> {
  const entries = Object.values(map);
  if (entries.length <= MAX_HYDRATED_SESSIONS) return map;
  entries.sort((a, b) => b.lastVisitedAt - a.lastVisitedAt);
  const kept: Record<string, SessionCacheEntry> = {};
  if (pinnedKey && map[pinnedKey]) {
    kept[pinnedKey] = map[pinnedKey];
  }
  for (const entry of entries) {
    if (Object.keys(kept).length >= MAX_HYDRATED_SESSIONS) break;
    kept[entry.key] = entry;
  }
  return kept;
}
