import type { InboxItem } from "@mino/client";

import { OfflineNotice } from "@/entities/host";
import { keyOf } from "@/entities/session";
import { useMino } from "@/shared/model/store";
import { Composer } from "@/widgets/composer";
import { Transcript } from "@/widgets/transcript";
import { useReadWhileViewing } from "../model/useReadWhileViewing";

export function SessionScreen({ item }: { item: InboxItem }) {
  const host = useMino((s) => s.hosts.find((candidate) => candidate.id === item.host)) ?? null;
  const key = keyOf(item);
  useReadWhileViewing(item);

  return (
    <>
      <Transcript key={`transcript-${key}`} host={item.host} session={item.session} />
      <div className="relative mx-auto w-full max-w-198 shrink-0 px-6 pb-4">
        {item.isOffline ? (
          <OfflineNotice host={host} detail="You can still read previous messages." />
        ) : (
          <Composer key={`composer-${key}`} target={{ kind: "session", host: item.host, session: item.session }} />
        )}
      </div>
    </>
  );
}
