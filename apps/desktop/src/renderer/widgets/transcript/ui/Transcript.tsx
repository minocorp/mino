import { useVirtualizer } from "@tanstack/react-virtual";
import { ArrowDown } from "lucide-react";
import { useMemo, useRef } from "react";
import type { InboxItem, TurnOutline } from "@mino/client";
import type { Delay } from "@mino/proto";
import { sessionKey } from "@mino/state";

import { Spinner } from "@mino/ui/components/spinner";
import { isArchiveSuggested } from "@/entities/session";
import { useFollowEnd } from "@/shared/lib/useFollowEnd";
import { useMino } from "@/shared/model/store";
import { IconButton } from "@/shared/ui/IconButton";
import { TranscriptProvider } from "../model/TranscriptContext";
import { buildTranscriptItems } from "../model/items";
import { useEarlierHistory } from "../model/useEarlierHistory";
import { useSelectionPin } from "../model/useSelectionPin";
import { TranscriptItemView } from "./TranscriptItemView";

const NO_TURNS: TurnOutline[] = [];
const ESTIMATED_ROW_HEIGHT = 96;
const LOAD_EARLIER_WITHIN = 400;

export function Transcript({ item }: { item: InboxItem }) {
  const { host, session } = item;
  const turns = useMino((s) => s.hydratedSessions[sessionKey(host, session.id)]?.turns) ?? NO_TURNS;
  const { isLoading, loadEarlier } = useEarlierHistory(host, session.id);

  return (
    <TranscriptProvider host={host} session={session}>
      <TranscriptList
        testId="conversation-scroll"
        turns={turns}
        isWorking={session.status === "working"}
        workingSinceMs={session.working_since_ms}
        delay={session.delay}
        offersArchive={isArchiveSuggested(item)}
        isLoading={isLoading}
        onReachStart={loadEarlier}
      />
    </TranscriptProvider>
  );
}

export function TranscriptList({
  testId,
  turns,
  isWorking,
  workingSinceMs,
  delay,
  offersArchive = false,
  isLoading = false,
  onReachStart,
}: {
  testId: string;
  turns: TurnOutline[];
  isWorking: boolean;
  workingSinceMs?: number | null;
  delay?: Delay | null;
  offersArchive?: boolean;
  isLoading?: boolean;
  onReachStart?: () => Promise<void>;
}) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const { isFollowing, trackScroll } = useFollowEnd(scrollRef, contentRef);
  const rangeExtractor = useSelectionPin(scrollRef);
  const items = useMemo(
    () => buildTranscriptItems(turns, { isWorking, workingSinceMs, delay, offersArchive }),
    [turns, isWorking, workingSinceMs, delay, offersArchive],
  );

  const virtualizer = useVirtualizer({
    count: items.length,
    getScrollElement: () => scrollRef.current,
    getItemKey: (index) => items[index].id,
    estimateSize: () => ESTIMATED_ROW_HEIGHT,
    overscan: 12,
    rangeExtractor,
  });

  const handleScroll = () => {
    const scroller = scrollRef.current;
    if (!scroller) return;
    trackScroll(scroller);
    if (scroller.scrollTop < LOAD_EARLIER_WITHIN) void onReachStart?.();
  };

  const scrollToEnd = () => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  };

  return (
    <div className="relative flex min-h-0 flex-1 flex-col">
      <div
        ref={scrollRef}
        data-testid={testId}
        onScroll={handleScroll}
        className="min-h-0 flex-1 overflow-y-auto px-4.5 pt-6 select-text [scrollbar-gutter:stable_both-edges]"
      >
        <div ref={contentRef} className="mx-auto max-w-186">
          {isLoading && <Spinner className="mx-auto mb-6 block text-muted-foreground" />}
          <div
            data-testid="virtual-transcript-list"
            className="relative"
            style={{ height: virtualizer.getTotalSize() }}
          >
            {virtualizer.getVirtualItems().map(({ index, key, start }) => (
              <div
                key={key}
                ref={virtualizer.measureElement}
                data-index={index}
                data-testid="virtual-row"
                className="absolute inset-x-0 top-0"
                style={{ transform: `translateY(${start}px)`, paddingBottom: items[index].gap }}
              >
                <TranscriptItemView item={items[index]} turns={turns} />
              </div>
            ))}
          </div>
        </div>
      </div>
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-6 bg-linear-to-t from-background to-transparent" />
      {!isFollowing && (
        <div className="absolute inset-x-0 bottom-3 flex justify-center pointer-events-none">
          <IconButton
            label="Scroll to end"
            onClick={scrollToEnd}
            className="pointer-events-auto animate-in rounded-full bg-popover text-foreground shadow-md ring-1 ring-foreground/10 fade-in-0 slide-in-from-bottom-2 hover:bg-accent dark:hover:bg-accent"
          >
            <ArrowDown />
          </IconButton>
        </div>
      )}
    </div>
  );
}
