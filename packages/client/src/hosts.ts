import { HostLink, type LinkState } from "./host-link";
import { parseRecord } from "./jsonrpc";
import type { OpenLink } from "./link";
import {
  isTailnetEndpoint,
  type AgentCatalog,
  type Host,
  type Peer,
  type Project,
  type Session,
  type TranscriptEvent,
} from "./protocol";
import { Store, type Schedule } from "./store";
import { EMPTY_TRANSCRIPT, applyEvent, withHistory, type Transcript } from "./transcript";

export const LOCAL_HOST = "local";

const LOCAL_NAME = "This computer";
const DISCOVER_INTERVAL_MS = 30_000;
const FORGET_AFTER_MS = 30 * 24 * 60 * 60 * 1000;
const CACHE_VERSION = 1;
const KEPT_TRANSCRIPTS = 5;
const FRAME_MS = 16;

export type KnownHost = {
  id: string;
  name: string;
  isLocal: boolean;
  isOffline: boolean;
  seenAtMs: number;
  sessions: readonly Session[];
  projects: readonly Project[];
  agents: readonly AgentCatalog[];
};

export type HostCache = {
  load: () => string | null;
  save: (text: string) => void;
};

type SavedHost = Omit<KnownHost, "isLocal" | "isOffline"> & { endpoint: string };

export class Hosts {
  readonly all: Store<readonly KnownHost[]>;
  readonly #open: OpenLink;
  readonly #client: Peer;
  readonly #cache: HostCache;
  readonly #links = new Map<string, HostLink>();
  readonly #transcripts = new Map<string, Store<Transcript | null>>();
  readonly #watching = new Map<string, number>();
  readonly #loading = new Map<string, Promise<void>>();
  readonly #discoverTimer: ReturnType<typeof setInterval>;

  constructor(open: OpenLink, client: Peer, cache: HostCache) {
    this.#open = open;
    this.#client = client;
    this.#cache = cache;
    const saved = loadHosts(cache);
    this.all = new Store(saved.map(knownHost));
    for (const host of saved) {
      this.#join(host.id, host.endpoint);
    }
    this.#discoverTimer = setInterval(() => void this.discover(), DISCOVER_INTERVAL_MS);
  }

  link(id: string): HostLink {
    const link = this.#links.get(id);
    if (!link) {
      throw new Error(`unknown host: ${id}`);
    }
    return link;
  }

  transcript(host: string, session: string): Store<Transcript | null> {
    const key = transcriptKey(host, session);
    const known = this.#transcripts.get(key);
    if (known) {
      return known;
    }
    const store = new Store<Transcript | null>(null, nextFrame);
    this.#transcripts.set(key, store);
    this.#forgetIdle();
    return store;
  }

  watchTranscript(host: string, session: string): () => void {
    const key = transcriptKey(host, session);
    const store = this.transcript(host, session);
    this.#watching.set(key, (this.#watching.get(key) ?? 0) + 1);
    let isFirst = true;
    const stop = this.link(host).subscribe<TranscriptEvent>({ session }, (event) => {
      const known = isFirst ? EMPTY_TRANSCRIPT : (store.get() ?? EMPTY_TRANSCRIPT);
      isFirst = false;
      store.set(applyEvent(known, event));
    });
    return () => {
      stop();
      const watchers = (this.#watching.get(key) ?? 1) - 1;
      if (watchers > 0) {
        this.#watching.set(key, watchers);
        return;
      }
      this.#watching.delete(key);
      this.#transcripts.delete(key);
      this.#transcripts.set(key, store);
      this.#forgetIdle();
    };
  }

  loadEarlier(host: string, session: string): Promise<void> {
    const key = transcriptKey(host, session);
    const known = this.#loading.get(key);
    if (known) {
      return known;
    }
    const store = this.transcript(host, session);
    const first = store.get()?.turns[0]?.id;
    if (!store.get()?.hasEarlier || first === undefined) {
      return Promise.resolve();
    }
    const loading = this.link(host)
      .history(session, first)
      .then((history) => {
        const latest = store.get();
        if (latest?.turns[0]?.id === first) {
          store.set(withHistory(latest, history));
        }
      })
      .finally(() => this.#loading.delete(key));
    this.#loading.set(key, loading);
    return loading;
  }

  async discover(): Promise<void> {
    const local = this.link(LOCAL_HOST);
    if (local.state !== "connected") {
      return;
    }
    const found = await local.hosts().catch(() => []);
    for (const host of found) {
      this.#welcome(host);
    }
  }

  dispose(): void {
    clearInterval(this.#discoverTimer);
    for (const link of this.#links.values()) {
      link.dispose();
    }
    this.#links.clear();
  }

  #forgetIdle(): void {
    const idle = [...this.#transcripts.keys()].filter((key) => !this.#watching.has(key));
    for (const key of idle.slice(0, Math.max(0, idle.length - KEPT_TRANSCRIPTS))) {
      this.#transcripts.delete(key);
    }
  }

  #welcome(host: Host): void {
    if (host.self) {
      this.#change(LOCAL_HOST, { name: host.name });
      return;
    }
    const endpoint = host.endpoints.find(isTailnetEndpoint)?.address;
    if (!endpoint) {
      return;
    }
    const link = this.#links.get(host.node);
    if (!link) {
      const joining = { ...emptyHost(host.node, host.name), endpoint };
      this.all.update((all) => [...all, knownHost(joining)]);
      this.#join(host.node, endpoint);
    } else if (link.endpoint !== endpoint) {
      link.moveTo(endpoint);
    }
    this.#change(host.node, { name: host.name });
  }

  #join(id: string, endpoint: string): void {
    const link = new HostLink(endpoint, this.#open, this.#client);
    this.#links.set(id, link);
    link.subscribe<Session[]>("sessions", (sessions) => this.#change(id, { sessions }));
    link.subscribe<Project[]>("projects", (projects) => this.#change(id, { projects }));
    link.onState((state) => this.#follow(id, link, state));
  }

  #follow(id: string, link: HostLink, state: LinkState): void {
    if (state === "offline") {
      this.#change(id, { isOffline: true });
      return;
    }
    if (state !== "connected") {
      return;
    }
    this.#change(id, { isOffline: false, seenAtMs: Date.now() });
    link
      .agents()
      .then((agents) => this.#change(id, { agents }))
      .catch(() => undefined);
    if (id === LOCAL_HOST) {
      void this.discover();
    }
  }

  #change(id: string, change: Partial<KnownHost>): void {
    const host = this.all.get().find((known) => known.id === id);
    if (!host || !differs(host, change)) {
      return;
    }
    this.all.update((all) => all.map((known) => (known.id === id ? { ...known, ...change } : known)));
    this.#save();
  }

  #save(): void {
    const hosts = this.all.get().map(({ isLocal: _, isOffline: __, ...host }) => ({
      ...host,
      endpoint: this.link(host.id).endpoint,
    }));
    this.#cache.save(JSON.stringify({ version: CACHE_VERSION, hosts }));
  }
}

function transcriptKey(host: string, session: string): string {
  return `${host}/${session}`;
}

const nextFrame: Schedule = (flush) => {
  if (typeof requestAnimationFrame === "function") {
    requestAnimationFrame(flush);
  } else {
    setTimeout(flush, FRAME_MS);
  }
};

function loadHosts(cache: HostCache): SavedHost[] {
  const saved = parseRecord(cache.load() ?? "");
  const hosts = saved?.version === CACHE_VERSION ? (saved.hosts as SavedHost[]) : [];
  const local = hosts.find((host) => host.id === LOCAL_HOST) ?? {
    ...emptyHost(LOCAL_HOST, LOCAL_NAME),
    endpoint: LOCAL_HOST,
  };
  const oldest = Date.now() - FORGET_AFTER_MS;
  const others = hosts.filter((host) => host.id !== LOCAL_HOST && host.seenAtMs > oldest);
  return [local, ...others];
}

function emptyHost(id: string, name: string): Omit<SavedHost, "endpoint"> {
  return { id, name, seenAtMs: Date.now(), sessions: [], projects: [], agents: [] };
}

function knownHost({ endpoint: _, ...host }: SavedHost): KnownHost {
  const isLocal = host.id === LOCAL_HOST;
  return { ...host, isLocal, isOffline: !isLocal };
}

function differs(host: KnownHost, change: Partial<KnownHost>): boolean {
  return Object.entries(change).some(([key, value]) => host[key as keyof KnownHost] !== value);
}
