import { createContext, type ReactNode, useContext, useMemo, useState } from "react";
import type { Session } from "@mino/proto";

import { rpc } from "@/shared/api/bridge";
import { showError } from "@/shared/lib/toast";

interface TranscriptContextValue {
  host: string;
  session: Session;
  subagent?: string;
  openKeys: ReadonlySet<string>;
  stepDetails: ReadonlyMap<number, string>;
  toggle: (key: string) => void;
  loadStepDetail: (entry: number) => Promise<boolean>;
}

const TranscriptContext = createContext<TranscriptContextValue | null>(null);

export function TranscriptProvider({
  host,
  session,
  subagent,
  children,
}: {
  host: string;
  session: Session;
  subagent?: string;
  children: ReactNode;
}) {
  const [openKeys, setOpenKeys] = useState<ReadonlySet<string>>(new Set());
  const [stepDetails, setStepDetails] = useState<ReadonlyMap<number, string>>(new Map());

  const value = useMemo<TranscriptContextValue>(
    () => ({
      host,
      session,
      subagent,
      openKeys,
      stepDetails,
      toggle: (key) => setOpenKeys((keys) => keys.symmetricDifference(new Set([key]))),
      loadStepDetail: async (entry) => {
        try {
          const detail = await rpc(host, "sessions/step", { id: session.id, subagent, entry });
          setStepDetails((details) => (details.get(entry) === detail ? details : new Map(details).set(entry, detail)));
          return true;
        } catch (error) {
          showError(error);
          return false;
        }
      },
    }),
    [host, session, subagent, openKeys, stepDetails],
  );

  return <TranscriptContext value={value}>{children}</TranscriptContext>;
}

export function useTranscript(): TranscriptContextValue {
  const value = useContext(TranscriptContext);
  if (!value) throw new Error("useTranscript must be used inside TranscriptProvider");
  return value;
}
