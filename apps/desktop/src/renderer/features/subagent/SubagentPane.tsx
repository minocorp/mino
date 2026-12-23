import type { InboxItem } from "@mino/client";

import { Spinner } from "@/components/ui/status";
import { TranscriptList } from "@/features/transcript/Transcript";
import { TranscriptProvider } from "@/features/transcript/TranscriptContext";
import { useSubagentTurns } from "./useSubagentTurns";

export function SubagentPane({ item, subagentId }: { item: InboxItem; subagentId: string }) {
  const { turns, error } = useSubagentTurns(item.host, item.session.id, subagentId);
  if (error) return <div className="p-4.5 text-muted-foreground">{error}</div>;
  if (!turns) return <Spinner className="m-4.5 text-muted-foreground" />;

  return (
    <TranscriptProvider host={item.host} session={item.session} subagent={subagentId}>
      <TranscriptList
        testId="subagent-scroll"
        turns={turns}
        isWorking={turns.length > 0 && turns.at(-1)?.ending === null}
      />
    </TranscriptProvider>
  );
}
