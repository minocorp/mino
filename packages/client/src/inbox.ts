import type { AgentCatalog, MachineSettings, Project, Session, Status } from "@mino/proto";

export type LinkState = "connected" | "connecting" | "offline";

export interface KnownHost {
  id: string;
  name: string;
  os: string | null;
  isLocal: boolean;
  address?: string;
  state: LinkState;
  seenAtMs: number;
  status: Status | null;
  settings: MachineSettings | null;
  isUpdateWaiting: boolean;
  projects: Project[];
  sessions: Session[];
  agents: AgentCatalog[];
}

export type Attention = "needs_you" | "working" | "idle";

export interface InboxItem {
  host: string;
  hostName: string;
  isOffline: boolean;
  project: string | null;
  session: Session;
}

export interface InboxSection {
  attention: Attention;
  items: InboxItem[];
}

const ATTENTION_RANK: Record<Attention, number> = {
  needs_you: 0,
  working: 1,
  idle: 2,
};

export function isHostOffline(state: LinkState): boolean {
  return state !== "connected" && state !== "connecting";
}

export function attentionOf(session: Session, isOffline: boolean): Attention {
  if (isOffline) return "idle";
  if (session.status === "working") return "working";
  if (session.status === "question" || session.status === "failed") return "needs_you";
  if (session.status === "idle" && session.is_unread) return "needs_you";
  return "idle";
}

export function buildInbox(hosts: KnownHost[], includeArchived = false): InboxSection[] {
  const entries: Array<{ attention: Attention; item: InboxItem }> = [];
  for (const host of hosts) {
    const offline = isHostOffline(host.state);
    for (const session of host.sessions) {
      if (!includeArchived && session.is_archived) continue;
      const project =
        session.project
          ? (host.projects.find((p) => p.id === session.project)?.name ?? null)
          : null;
      entries.push({
        attention: attentionOf(session, offline),
        item: {
          host: host.id,
          hostName: host.name,
          isOffline: offline,
          project,
          session,
        },
      });
    }
  }

  entries.sort((a, b) => {
    const rank = ATTENTION_RANK[a.attention] - ATTENTION_RANK[b.attention];
    if (rank !== 0) return rank;
    const pin = Number(Boolean(b.item.session.is_pinned)) - Number(Boolean(a.item.session.is_pinned));
    if (pin !== 0) return pin;
    return b.item.session.updated_at_ms - a.item.session.updated_at_ms;
  });

  const sections: InboxSection[] = [];
  for (const entry of entries) {
    const last = sections[sections.length - 1];
    if (last && last.attention === entry.attention) {
      last.items.push(entry.item);
    } else {
      sections.push({ attention: entry.attention, items: [entry.item] });
    }
  }
  return sections;
}

export function urgentDotOf(items: InboxItem[]): "question" | "failed" | "working" | "unread" | null {
  if (items.some((i) => !i.isOffline && i.session.status === "question")) return "question";
  if (items.some((i) => !i.isOffline && i.session.status === "failed")) return "failed";
  if (items.some((i) => !i.isOffline && i.session.status === "working")) return "working";
  if (items.some((i) => !i.isOffline && i.session.is_unread)) return "unread";
  return null;
}
