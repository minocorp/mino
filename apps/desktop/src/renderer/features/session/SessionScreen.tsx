import type { InboxItem } from "@mino/client";

import { keyOf } from "@/actions/sessions";
import { OfflineNotice } from "@/components/OfflineNotice";
import { Composer } from "@/features/composer/Composer";
import { useMino } from "@/state/store";
import { Transcript } from "@/features/transcript/Transcript";
import { useReadWhileViewing } from "./useReadWhileViewing";

export function SessionScreen({ item }: { item: InboxItem }) {
  const host = useMino((s) => s.hosts.find((candidate) => candidate.id === item.host)) ?? null;
  const key = keyOf(item);
  useReadWhileViewing(item);

  return (
    <>
      <Transcript key={`transcript-${key}`} host={item.host} session={item.session} />
      <div className="mx-auto w-full max-w-198 shrink-0 px-6 pb-4">
        {item.isOffline ? (
          <OfflineNotice host={host} detail="You can still read previous messages." />
        ) : (
          <Composer key={`composer-${key}`} target={{ kind: "session", host: item.host, session: item.session }} />
        )}
      </div>
    </>
  );
}
