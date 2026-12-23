import { createContext, type ReactNode, useContext, useMemo, useState } from "react";
import type { Session } from "@mino/proto";

import { rpc } from "@/shared/api/bridge";
import { showError } from "@/shared/lib/toast";

interface TranscriptContextValue {
  host: string;
  session: Session;
  openKeys: ReadonlySet<string>;
  stepDetails: ReadonlyMap<number, string>;
  toggle: (key: string) => void;
  loadStepDetail: (entry: number) => Promise<void>;
}

const TranscriptContext = createContext<TranscriptContextValue | null>(null);

export function TranscriptProvider({
  host,
  session,
  children,
}: {
  host: string;
  session: Session;
  children: ReactNode;
}) {
  const [openKeys, setOpenKeys] = useState<ReadonlySet<string>>(new Set());
  const [stepDetails, setStepDetails] = useState<ReadonlyMap<number, string>>(new Map());

  const value = useMemo<TranscriptContextValue>(
    () => ({
      host,
      session,
      openKeys,
      stepDetails,
      toggle: (key) => setOpenKeys((keys) => keys.symmetricDifference(new Set([key]))),
      loadStepDetail: async (entry) => {
        if (stepDetails.has(entry)) return;
        try {
          const detail = await rpc(host, "sessions/step", { id: session.id, entry });
          setStepDetails((details) => new Map(details).set(entry, detail));
        } catch (error) {
          showError(error);
        }
      },
    }),
    [host, session, openKeys, stepDetails],
  );

  return <TranscriptContext value={value}>{children}</TranscriptContext>;
}

export function useTranscript(): TranscriptContextValue {
  const value = useContext(TranscriptContext);
  if (!value) throw new Error("useTranscript must be used inside TranscriptProvider");
  return value;
}
