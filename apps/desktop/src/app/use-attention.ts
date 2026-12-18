import { useEffect, useEffectEvent } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";

import { toast } from "@mino/ui/components/toast";

import type { SessionRef } from "../features/sessions";

import { hosts } from "./hosts";
import { reportError } from "./report-error";
import type { View } from "./view";

type Alert = {
  host: string;
  host_name: string;
  session: string;
  title: string;
  reason: "question" | "failed" | "finished";
};

const SAID: Record<Alert["reason"], string> = {
  question: "Needs your answer",
  failed: "Failed",
  finished: "Finished",
};

export function useAttention(view: View, onOpen: (session: SessionRef) => void): void {
  const open = useEffectEvent(onOpen);
  const viewedHost = view.kind === "session" ? view.session.host : null;
  const viewedId = view.kind === "session" ? view.session.id : null;

  useEffect(() => {
    let sent = "";
    const send = () => {
      const watched = hosts.all.get().map(({ id, name }) => ({ id, name, endpoint: hosts.link(id).endpoint }));
      const text = JSON.stringify(watched);
      if (text !== sent) {
        sent = text;
        invoke("watch_hosts", { hosts: watched }).catch(reportError);
      }
    };
    send();
    return hosts.all.subscribe(send);
  }, []);

  useEffect(() => {
    const viewed = viewedHost && viewedId ? { host: viewedHost, id: viewedId } : null;
    invoke("set_view", { view: viewed }).catch(reportError);
  }, [viewedHost, viewedId]);

  useEffect(() => {
    const stopping = listen<Alert>("attention", ({ payload }) => {
      toast.add({
        title: payload.title,
        description: SAID[payload.reason],
        actionProps: { children: "Open", onClick: () => open({ host: payload.host, id: payload.session }) },
      });
    });
    return () => {
      void stopping.then((stop) => stop());
    };
  }, []);
}
