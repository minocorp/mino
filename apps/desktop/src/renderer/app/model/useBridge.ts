import { useEffect, useState } from "react";
import type { TranscriptEvent } from "@mino/proto";
import { sessionKey } from "@mino/state";

import { useIsConnected } from "@/entities/host";
import { setUpdate } from "@/entities/update";
import { bridgeSync, getBridge, rpc } from "@/shared/api/bridge";
import { showError } from "@/shared/lib/toast";
import { runCommand } from "@/shared/model/commands";
import { minoStore, useMino } from "@/shared/model/store";
import { useWindowLayout } from "@/shared/model/windowView";

export function useBridge(): { isReady: boolean; isFullscreen: boolean } {
  const [isReady, setIsReady] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  useEffect(() => {
    const cleanups: Array<() => void> = [];
    let isStale = false;

    void getBridge().then(async (bridge) => {
      if (isStale) return;
      const { setHosts, navigate } = minoStore.getState();
      cleanups.push(
        bridge.onHosts(setHosts),
        bridge.onFullscreen(setIsFullscreen),
        bridge.onCommand(runCommand),
        bridge.onUpdate(setUpdate),
        bridge.onFocusSession(({ host, sessionId }) => navigate({ kind: "session", host, sessionId })),
      );
      setIsReady(true);
      void bridge.updateState().then((update) => !isStale && setUpdate(update));
      const hosts = await bridge.snapshotHosts().catch(() => []);
      if (!isStale && hosts.length > 0) setHosts(hosts);
    });

    return () => {
      isStale = true;
      for (const cleanup of cleanups) cleanup();
    };
  }, []);

  return { isReady, isFullscreen };
}

export function useReportedView(isReady: boolean): void {
  const route = useMino((s) => s.route);
  const { isSidebarVisible } = useWindowLayout();

  useEffect(() => {
    if (!isReady) return;
    const session = route.kind === "session" ? { host: route.host, sessionId: route.sessionId } : null;
    void bridgeSync().setView({ session, isSidebarShown: isSidebarVisible });
  }, [isReady, route, isSidebarVisible]);
}

export function useFreshPullRequests(isReady: boolean): void {
  useEffect(() => {
    if (!isReady) return;
    const check = () => {
      for (const { id, state } of minoStore.getState().hosts) {
        if (state === "connected") void rpc(id, "pull_requests/check", null).catch(() => {});
      }
    };
    window.addEventListener("focus", check);
    return () => window.removeEventListener("focus", check);
  }, [isReady]);
}

export function useSessionStream(isReady: boolean): void {
  const route = useMino((s) => s.route);
  const isConnected = useIsConnected(route.kind === "session" ? route.host : null);

  useEffect(() => {
    if (!isReady || !isConnected || route.kind !== "session") return;
    const { host, sessionId } = route;
    const { applyTranscript, syncTerminalsForSession } = minoStore.getState();
    let isStale = false;

    const subscription = bridgeSync().subscribeSession(host, sessionId, (event) => {
      if (!isStale) applyTranscript(host, sessionId, event as TranscriptEvent);
    });
    subscription.catch(showError);

    rpc(host, "terminals/list", { session: sessionId })
      .then((terminals) => !isStale && syncTerminalsForSession(sessionKey(host, sessionId), terminals))
      .catch(() => {});

    return () => {
      isStale = true;
      void subscription.then((unsubscribe) => unsubscribe()).catch(() => {});
    };
  }, [isReady, isConnected, route]);
}
