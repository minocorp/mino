import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { buildInbox, type InboxItem, isHostOffline } from "@mino/client";
import type { Checkout, TranscriptEvent } from "@mino/proto";
import { sessionKey } from "@mino/state";

import { bridgeSync, getBridge } from "../../client/bridge";
import { minoStore, useMino } from "../../state/useStore";
import { ResizeHandle } from "../../components/ui/brand";
import { AlertConfirmDialog } from "../../components/ui/dialog";
import { type ToastAction, type ToastItem, ToastStack } from "../../components/ui/toast";
import { Composer, type PendingAttachment } from "../composer/Composer";
import { AddProjectModal } from "../modals/AddProjectModal";
import { SettingsModal, type SettingsTab } from "../modals/SettingsModal";
import { OfflineNote, PlaceBar, resolvePlace } from "../new-session/PlaceBar";
import { PreviewPane } from "../preview/PreviewPane";
import { ReviewPanel } from "../review/ReviewPanel";
import { ConversationView } from "../session/ConversationView";
import { Sidebar } from "../sidebar/Sidebar";
import { TerminalPane } from "../terminal/TerminalPane";
import { CommandPalette } from "./CommandPalette";
import { TopBar } from "./TopBar";

const DEFAULT_SIDEBAR_W = 240;
const DEFAULT_PANEL_W = 420;
const MIN_PANEL_W = 280;
const MIN_CONVERSATION_W = 340;

function deleteMessage(item: InboxItem): string {
  const { title, status, worktree_branch } = item.session;
  const working = status === "working";
  const hasWorktree = Boolean(worktree_branch);
  if (!working && !hasWorktree) return `Delete "${title}"? This removes the session history permanently.`;
  if (working && !hasWorktree) return `"${title}" is currently working. Deleting it will stop the agent and remove its history.`;
  if (!working && hasWorktree) return `Delete "${title}" and clean up its worktree? Uncommitted changes will be preserved on disk.`;
  return `"${title}" is currently working in a worktree. Deleting it will stop the agent and clean up the worktree (uncommitted changes are preserved).`;
}

export function MainWindow() {
  const hosts = useMino((s) => s.hosts);
  const route = useMino((s) => s.route);
  const place = useMino((s) => s.place);
  const sidebarShown = useMino((s) => s.sidebarShown);
  const sidebarWidth = useMino((s) => s.sidebarWidth);
  const panelWidth = useMino((s) => s.panelWidth);
  const theme = useMino((s) => s.theme);
  const highContrast = useMino((s) => s.highContrast);
  const panelOpen = useMino((s) => s.panelOpen);
  const panelMaximized = useMino((s) => s.panelMaximized);
  const panelTabs = useMino((s) => s.panelTabs);
  const activePanelTabId = useMino((s) => s.activePanelTabId);

  const [ready, setReady] = useState(false);
  const [insetWidth, setInsetWidth] = useState(900);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [settingsTab, setSettingsTab] = useState<SettingsTab | null>(null);
  const [addProjectOpen, setAddProjectOpen] = useState(false);
  const [deletingItem, setDeletingItem] = useState<InboxItem | null>(null);
  const [startingLocal, setStartingLocal] = useState(false);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [chosenCheckout, setChosenCheckout] = useState<{ project: string | null; checkout: Checkout }>({
    project: null,
    checkout: { kind: "current" },
  });
  const [extraAttachments, setExtraAttachments] = useState<PendingAttachment[]>([]);
  const insetRef = useRef<HTMLDivElement>(null);

  const pushToast = useCallback(
    (title: string, detail?: string, tone: "default" | "error" = "default", action?: ToastAction) => {
      const id = `t-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [...prev.slice(-3), { id, title, detail, tone, action }]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 6000);
    },
    [],
  );

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  useEffect(() => {
    const el = insetRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      const w = entries[0]?.contentRect.width;
      if (w) setInsetWidth(w);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const resolvedPanelWidth = useMemo(() => {
    if (insetWidth <= 0) return panelWidth;
    const widest = Math.max(MIN_PANEL_W, Math.min(insetWidth * 0.7, insetWidth - MIN_CONVERSATION_W));
    return Math.round(Math.min(Math.max(panelWidth, MIN_PANEL_W), widest));
  }, [panelWidth, insetWidth]);

  const resolvedBaseTheme: "dark" | "light" = useMemo(() => {
    if (theme === "system") {
      return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
    }
    return theme;
  }, [theme]);

  useEffect(() => {
    const attr = highContrast ? `${resolvedBaseTheme}-hc` : resolvedBaseTheme;
    document.documentElement.setAttribute("data-theme", attr);
    if (ready) {
      void bridgeSync().setThemeBg(resolvedBaseTheme);
    }
  }, [resolvedBaseTheme, highContrast, ready]);

  const allItems = useMemo(() => buildInbox(hosts, true).flatMap((sec) => sec.items), [hosts]);
  const activeItem: InboxItem | null = useMemo(() => {
    if (route.kind !== "session") return null;
    return allItems.find((i) => i.host === route.host && i.session.id === route.sessionId) ?? null;
  }, [route, allItems]);

  const chosenPlace = useMemo(() => resolvePlace(hosts, place), [hosts, place]);
  const effectiveCheckout: Checkout =
    chosenCheckout.project === (chosenPlace?.project?.id ?? null) ? chosenCheckout.checkout : { kind: "current" };

  const activeSession = activeItem?.session ?? null;
  const activeHostId = activeItem?.host ?? chosenPlace?.host.id ?? hosts[0]?.id ?? "local";
  const activeBranch = useMemo(() => {
    if (!activeItem) return null;
    if (activeItem.session.worktree_branch) return activeItem.session.worktree_branch;
    const h = hosts.find((x) => x.id === activeItem.host);
    return h?.projects.find((p) => p.id === activeItem.session.project)?.branch ?? null;
  }, [activeItem, hosts]);

  const handleOpenAddProject = useCallback(async () => {
    setSearchOpen(false);
    setSettingsTab(null);
    const currentHosts = minoStore.getState().hosts;
    const local = currentHosts.find((h) => h.isLocal);
    if (currentHosts.length <= 1 && local && !isHostOffline(local.state)) {
      const picked = await bridgeSync().pickFolder();
      if (!picked) return;
      try {
        const project = await bridgeSync().rpc(local.id, "projects/add", { path: picked });
        minoStore.getState().setPlace({ host: local.id, project: project.id });
        minoStore.getState().navigate({ kind: "newSession" });
      } catch (err) {
        pushToast(String(err), undefined, "error");
      }
      return;
    }
    setAddProjectOpen(true);
  }, [pushToast]);

  const handleStartLocal = useCallback(async () => {
    if (startingLocal) return;
    setStartingLocal(true);
    try {
      await bridgeSync().startLocalDaemon();
    } catch (err) {
      pushToast(String(err), undefined, "error");
    } finally {
      setStartingLocal(false);
    }
  }, [startingLocal, pushToast]);

  const handleOpenTerminalTab = useCallback(async () => {
    if (!activeItem || activeItem.isOffline) return;
    try {
      const term = await bridgeSync().rpc(activeItem.host, "terminals/open", {
        session: activeItem.session.id,
        size: { cols: 80, rows: 24 },
      });
      minoStore.getState().openPanelTab({
        id: `term-${term.id}`,
        kind: "terminal",
        label: `Terminal ${term.number}`,
        terminalId: term.id,
        terminalNumber: term.number,
      });
    } catch (err) {
      pushToast(String(err), undefined, "error");
    }
  }, [activeItem, pushToast]);

  const handleStopActiveSession = useCallback(async () => {
    if (!activeItem || activeItem.session.status !== "working") return;
    try {
      const returned = await bridgeSync().rpc(activeItem.host, "sessions/stop", { id: activeItem.session.id });
      if (returned?.text) {
        minoStore.getState().giveBackDraft(sessionKey(activeItem.host, activeItem.session.id), returned);
      }
    } catch (err) {
      pushToast(String(err), undefined, "error");
    }
  }, [activeItem, pushToast]);

  // Bootstrap bridge & host subscriptions
  const cmdHandlersRef = useRef({
    openAddProject: () => {},
    openTerminal: () => {},
    stopSession: () => {},
    renameSession: () => {},
  });
  cmdHandlersRef.current = {
    openAddProject: () => void handleOpenAddProject(),
    openTerminal: () => void handleOpenTerminalTab(),
    stopSession: () => void handleStopActiveSession(),
    renameSession: () => {
      if (!activeItem || activeItem.isOffline) return;
      minoStore.getState().setSidebarShown(true);
      minoStore.getState().setRenamingKey(sessionKey(activeItem.host, activeItem.session.id));
    },
  };

  useEffect(() => {
    let unsubHosts: (() => void) | null = null;
    let unsubFull: (() => void) | null = null;
    let unsubCmd: (() => void) | null = null;
    let unsubFocus: (() => void) | null = null;

    void getBridge().then(async (bridge) => {
      setReady(true);
      unsubHosts = bridge.onHosts((nextHosts) => {
        minoStore.getState().setHosts(nextHosts);
      });
      const initialHosts = await bridge.snapshotHosts().catch(() => []);
      if (initialHosts.length > 0) {
        minoStore.getState().setHosts(initialHosts);
      }
      unsubFull = bridge.onFullscreen((full) => setIsFullscreen(full));
      unsubFocus = bridge.onFocusSession(({ host, sessionId }) => {
        minoStore.getState().navigate({ kind: "session", host, sessionId });
      });
      unsubCmd = bridge.onCommand((cmd) => {
        switch (cmd) {
          case "new-session":
            minoStore.getState().navigate({ kind: "newSession" });
            break;
          case "open-search":
            setSearchOpen((o) => !o);
            break;
          case "open-settings":
            setSettingsTab("computer");
            break;
          case "open-shortcuts":
            setSettingsTab("shortcuts");
            break;
          case "show-logs":
            void bridgeSync()
              .machineStatus("local")
              .then((m) => {
                if (m.logFile) void bridgeSync().openPath(m.logFile);
              });
            break;
          case "add-project":
            cmdHandlersRef.current.openAddProject();
            break;
          case "toggle-sidebar":
            minoStore.getState().setSidebarShown(!minoStore.getState().sidebarShown);
            break;
          case "toggle-panel":
            if (minoStore.getState().route.kind === "session") {
              minoStore.getState().setPanelOpen(!minoStore.getState().panelOpen);
            }
            break;
          case "nav-back":
            minoStore.getState().goBack();
            break;
          case "nav-forward":
            minoStore.getState().goForward();
            break;
          case "next-needed":
            minoStore.getState().jumpToNextNeeded();
            break;
          case "stop-session":
            cmdHandlersRef.current.stopSession();
            break;
          case "new-terminal":
            cmdHandlersRef.current.openTerminal();
            break;
          case "rename-session":
            cmdHandlersRef.current.renameSession();
            break;
        }
      });
    });

    return () => {
      unsubHosts?.();
      unsubFull?.();
      unsubCmd?.();
      unsubFocus?.();
    };
  }, []);

  // Global keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const mod = e.metaKey || e.ctrlKey;
      if (!mod) return;
      const key = e.key.toLowerCase();
      if (key === "k") {
        e.preventDefault();
        setSearchOpen((o) => !o);
      } else if (key === "b") {
        e.preventDefault();
        minoStore.getState().setSidebarShown(!minoStore.getState().sidebarShown);
      } else if (key === "j") {
        if (minoStore.getState().route.kind === "session") {
          e.preventDefault();
          minoStore.getState().setPanelOpen(!minoStore.getState().panelOpen);
        }
      } else if (key === "n" && !e.shiftKey) {
        e.preventDefault();
        minoStore.getState().navigate({ kind: "newSession" });
      } else if (key === "o" && e.shiftKey) {
        e.preventDefault();
        cmdHandlersRef.current.openAddProject();
      } else if (key === ",") {
        e.preventDefault();
        setSettingsTab("computer");
      } else if (key === "/") {
        e.preventDefault();
        setSettingsTab("shortcuts");
      } else if (key === "[") {
        e.preventDefault();
        minoStore.getState().goBack();
      } else if (key === "]") {
        e.preventDefault();
        minoStore.getState().goForward();
      } else if (key === ".") {
        e.preventDefault();
        cmdHandlersRef.current.stopSession();
      } else if (key === "t" && !e.shiftKey) {
        if (minoStore.getState().route.kind === "session") {
          e.preventDefault();
          cmdHandlersRef.current.openTerminal();
        }
      } else if (e.key === "Enter" && e.shiftKey) {
        e.preventDefault();
        minoStore.getState().jumpToNextNeeded();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  // Subscribe only to active session's transcript stream + sync open terminals
  useEffect(() => {
    if (!ready || route.kind !== "session") return;
    let cancelled = false;
    let unsub: (() => Promise<void>) | null = null;
    const sKey = sessionKey(route.host, route.sessionId);

    void bridgeSync()
      .subscribeSession(route.host, route.sessionId, (event) => {
        if (!cancelled) {
          minoStore.getState().applyTranscript(route.host, route.sessionId, event as TranscriptEvent);
        }
      })
      .then((fn) => {
        if (cancelled) void fn();
        else unsub = fn;
      })
      .catch(() => {});

    void bridgeSync()
      .rpc(route.host, "terminals/list", { session: route.sessionId })
      .then((terms) => {
        if (!cancelled) minoStore.getState().syncTerminalsForSession(sKey, terms);
      })
      .catch(() => {});

    return () => {
      cancelled = true;
      if (unsub) void unsub();
    };
  }, [ready, route]);

  const handleOpenPreviewTab = () => {
    const id = `preview-${Date.now()}`;
    minoStore.getState().openPanelTab({
      id,
      kind: "preview",
      label: "Preview",
      previewUrl: "http://localhost:5173",
    });
  };

  const handleCloseTab = (tabId: string) => {
    const tab = panelTabs.find((t) => t.id === tabId);
    if (tab?.kind === "preview") {
      void bridgeSync().preview.close(tab.id);
    } else if (tab?.kind === "terminal" && tab.terminalId) {
      void bridgeSync().rpc(activeHostId, "terminals/close", { id: tab.terminalId }).catch(() => {});
    }
    minoStore.getState().closePanelTab(tabId);
  };

  const handleConfirmDelete = async () => {
    const item = deletingItem;
    setDeletingItem(null);
    if (!item) return;
    try {
      const deleted = await bridgeSync().rpc(item.host, "sessions/delete", { id: item.session.id });
      if (activeItem?.host === item.host && activeItem.session.id === item.session.id) {
        minoStore.getState().navigate({ kind: "newSession" });
      }
      if (deleted?.kept_worktree) {
        const keptPath = deleted.kept_worktree;
        if (item.host === "local") {
          pushToast(
            "Worktree kept",
            "Uncommitted changes were preserved on disk.",
            "default",
            { label: "Show in Finder", run: () => void bridgeSync().openInEditor("finder", keptPath) },
          );
        } else {
          pushToast("Worktree kept", keptPath);
        }
      }
    } catch (err) {
      pushToast(String(err), undefined, "error");
    }
  };

  const handleCrossModelReview = async (target?: InboxItem) => {
    const hostId = target?.host ?? activeHostId;
    const sess = target?.session ?? activeSession;
    if (!sess) return;
    const otherAgent = sess.agent === "claude" ? "codex" : "claude";
    const h = hosts.find((x) => x.id === hostId);
    const catalog = h?.agents.find((a) => a.agent === otherAgent);
    const model = catalog?.models.find((m) => m.is_default)?.id ?? catalog?.models[0]?.id ?? "default";
    try {
      const created = await bridgeSync().rpc(hostId, "sessions/start", {
        project: sess.project,
        checkout: { kind: "current" },
        agent: otherAgent,
        model,
        effort: "high",
        text: `Review the current uncommitted git diff for session "${sess.title}" and report any bugs, edge cases, or regressions.`,
      });
      minoStore.getState().navigate({ kind: "session", host: hostId, sessionId: created.id });
      pushToast(`Started cross-model review with ${otherAgent}`);
    } catch (err) {
      pushToast(String(err), undefined, "error");
    }
  };

  const handleCapturePreviewScreenshot = async (base64Png: string) => {
    const id = `snap-${Date.now()}`;
    const previewUrl = `data:image/png;base64,${base64Png}`;
    setExtraAttachments((prev) => [
      ...prev,
      { id, name: "preview-screenshot.png", mediaType: "image/png", previewUrl, uploading: true },
    ]);
    try {
      const uploaded = await bridgeSync().rpc(activeHostId, "uploads/add", {
        name: "preview-screenshot.png",
        media_type: "image/png",
        data: base64Png,
      });
      setExtraAttachments((prev) =>
        prev.map((a) => (a.id === id ? { ...a, uploading: false, attachment: uploaded } : a)),
      );
    } catch {
      setExtraAttachments((prev) => prev.map((a) => (a.id === id ? { ...a, uploading: false } : a)));
    }
  };

  const isSessionView = route.kind === "session" && activeItem !== null;
  const showSidePanel = isSessionView && panelOpen;
  const isMaximized = showSidePanel && panelMaximized;

  return (
    <div className="w-full h-full flex flex-col overflow-hidden bg-sidebar text-foreground">
      <TopBar
        sidebarWidth={sidebarWidth}
        sidebarShown={sidebarShown}
        panelWidth={resolvedPanelWidth}
        isFullscreen={isFullscreen}
        activeItem={activeItem}
        onToggleSidebar={() => minoStore.getState().setSidebarShown(!sidebarShown)}
        onOpenSearch={() => setSearchOpen((o) => !o)}
        onOpenTerminalTab={() => void handleOpenTerminalTab()}
        onOpenPreviewTab={handleOpenPreviewTab}
        onShowAllChanges={() => minoStore.getState().focusDiffFile(null, null)}
        onCloseTab={handleCloseTab}
        onRequestDelete={setDeletingItem}
        onCrossModelReview={(item) => void handleCrossModelReview(item)}
        onToast={pushToast}
      />

      <div className="flex-1 min-h-0 flex">
        {sidebarShown && (
          <>
            <Sidebar
              width={sidebarWidth}
              settingsOpen={settingsTab !== null}
              onOpenSettings={() => setSettingsTab("computer")}
              onOpenAddProject={() => void handleOpenAddProject()}
              onRequestDelete={setDeletingItem}
              onToast={pushToast}
              onCrossModelReview={(item) => void handleCrossModelReview(item)}
            />
            <ResizeHandle
              onResize={(dx) => minoStore.getState().setSidebarWidth(minoStore.getState().sidebarWidth + dx)}
              onReset={() => minoStore.getState().setSidebarWidth(DEFAULT_SIDEBAR_W)}
            />
          </>
        )}

        {/* Single Inset Content Card matching ScreenCard.swift (10px corner, 1px border, 8px inset) */}
        <main className="flex-1 min-w-0 h-full pb-2 pr-2 flex" style={{ paddingLeft: sidebarShown ? 0 : 8 }}>
          <div
            ref={insetRef}
            className="flex-1 min-w-0 h-full rounded-[10px] overflow-hidden flex bg-background border border-border"
          >
            {!isMaximized && (
              <section className="flex-1 min-w-0 h-full flex flex-col">
                {isSessionView ? (
                  <>
                    <ConversationView host={activeItem.host} session={activeItem.session} onToast={pushToast} />
                    <div className="shrink-0 w-full max-w-[744px] mx-auto px-6 pb-4">
                      {activeItem.isOffline ? (
                        <OfflineNote
                          host={hosts.find((h) => h.id === activeItem.host) ?? null}
                          detail="You can still read previous messages."
                          onStartLocal={() => void handleStartLocal()}
                          startingLocal={startingLocal}
                        />
                      ) : (
                        <Composer
                          host={activeItem.host}
                          projectId={activeItem.session.project ?? null}
                          checkout={{ kind: "current" }}
                          session={activeItem.session}
                          isNewSession={false}
                          extraAttachments={extraAttachments}
                          onClearExtraAttachments={(id) =>
                            setExtraAttachments((prev) => prev.filter((a) => a.id !== id))
                          }
                          onToast={pushToast}
                        />
                      )}
                    </div>
                  </>
                ) : (
                  /* Serene NewSessionScreen matching NewSessionScreen.swift (Composer + PlaceBar, lifted 48px) */
                  <div className="flex-1 min-h-0 flex flex-col items-center justify-center px-6 pb-[48px]">
                    {chosenPlace && (
                      <div className="w-full max-w-[744px]">
                        {isHostOffline(chosenPlace.host.state) ? (
                          <OfflineNote
                            host={chosenPlace.host}
                            onStartLocal={() => void handleStartLocal()}
                            startingLocal={startingLocal}
                          />
                        ) : (
                          <Composer
                            key={`${chosenPlace.host.id}/${chosenPlace.project?.id ?? ""}`}
                            host={chosenPlace.host.id}
                            projectId={chosenPlace.project?.id ?? null}
                            checkout={effectiveCheckout}
                            session={null}
                            isNewSession
                            extraAttachments={extraAttachments}
                            onClearExtraAttachments={(id) =>
                              setExtraAttachments((prev) => prev.filter((a) => a.id !== id))
                            }
                            onToast={pushToast}
                          />
                        )}
                        <PlaceBar
                          place={chosenPlace}
                          checkout={effectiveCheckout}
                          onChooseCheckout={(next) =>
                            setChosenCheckout({ project: chosenPlace.project?.id ?? null, checkout: next })
                          }
                          onOpenAddProject={() => void handleOpenAddProject()}
                        />
                      </div>
                    )}
                  </div>
                )}
              </section>
            )}

            {/* 1px Divider + Per-Session SidePanel */}
            {showSidePanel && (
              <>
                {!isMaximized && (
                  <ResizeHandle
                    invert
                    visibleLine
                    onResize={(dx) => minoStore.getState().setPanelWidth(minoStore.getState().panelWidth + dx)}
                    onReset={() => minoStore.getState().setPanelWidth(DEFAULT_PANEL_W)}
                  />
                )}
                <aside
                  data-testid="side-panel"
                  className="h-full flex flex-col min-w-0 bg-background"
                  style={{
                    width: isMaximized ? undefined : resolvedPanelWidth,
                    flex: isMaximized ? "1 1 0%" : "0 0 auto",
                  }}
                >
                  {panelTabs.map((tab) => {
                    const isVisible = activePanelTabId === tab.id;
                    if (tab.kind === "review") {
                      return (
                        <div key={tab.id} className={isVisible ? "flex-1 min-h-0 flex flex-col" : "hidden"}>
                          <ReviewPanel
                            host={activeHostId}
                            session={activeSession}
                            branch={activeBranch}
                            onToast={pushToast}
                            onCrossModelReview={() => void handleCrossModelReview()}
                          />
                        </div>
                      );
                    }
                    if (tab.kind === "terminal" && tab.terminalId) {
                      const sKey = activeItem ? sessionKey(activeItem.host, activeItem.session.id) : "";
                      return (
                        <div key={tab.id} className={isVisible ? "flex-1 min-h-0 flex flex-col" : "hidden"}>
                          <TerminalPane
                            host={activeHostId}
                            terminalId={tab.terminalId}
                            isVisible={isVisible}
                            themeMode={resolvedBaseTheme}
                            onExited={() => {
                              if (sKey && tab.terminalId) {
                                minoStore.getState().dropTerminalTab(sKey, tab.terminalId);
                              }
                            }}
                          />
                        </div>
                      );
                    }
                    if (tab.kind === "preview") {
                      return (
                        <div key={tab.id} className={isVisible ? "flex-1 min-h-0 flex flex-col" : "hidden"}>
                          <PreviewPane
                            tabId={tab.id}
                            initialUrl={tab.previewUrl ?? "http://localhost:5173"}
                            isVisible={isVisible}
                            onCaptureScreenshot={(png) => void handleCapturePreviewScreenshot(png)}
                            onToast={pushToast}
                          />
                        </div>
                      );
                    }
                    return null;
                  })}
                </aside>
              </>
            )}
          </div>
        </main>
      </div>

      <CommandPalette
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
        onOpenSettings={() => setSettingsTab("computer")}
        onOpenAddProject={() => void handleOpenAddProject()}
      />
      <AddProjectModal
        open={addProjectOpen}
        onClose={() => setAddProjectOpen(false)}
        onStartLocal={() => void handleStartLocal()}
        onToast={pushToast}
      />
      <SettingsModal
        open={settingsTab !== null}
        initialTab={settingsTab ?? "computer"}
        onClose={() => setSettingsTab(null)}
        onToast={pushToast}
      />
      <AlertConfirmDialog
        open={deletingItem !== null}
        title="Delete Session?"
        message={deletingItem ? deleteMessage(deletingItem) : ""}
        confirmLabel="Delete"
        onCancel={() => setDeletingItem(null)}
        onConfirm={() => void handleConfirmDelete()}
      />
      <ToastStack items={toasts} onDismiss={dismissToast} />
    </div>
  );
}
