import { type ComposerDraft, type createMinoStore, type MinoStoreState, PANEL_WIDTH, SIDEBAR_WIDTH } from "@mino/state";

const PREFERENCES_KEY = "mino-desktop-prefs-v2";
const FORMER_PREFERENCES_KEY = "mino-desktop-prefs-v1";
const FORMER_SIDEBAR_WIDTH = 240;
const FORMER_PANEL_WIDTH = 420;
const DRAFTS_KEY = "mino-desktop-drafts-v1";
const DRAFT_SAVE_DELAY_MS = 400;

const PERSISTED_FIELDS = [
  "sidebarShown",
  "sidebarWidth",
  "panelWidth",
  "place",
  "lastChoice",
  "groupBy",
  "sortBy",
  "showArchived",
  "density",
  "theme",
  "highContrast",
  "externalEditor",
  "notifyOnQuestion",
  "notifyOnFailed",
  "notifyOnFinished",
  "sessionPanels",
  "panelOrder",
] as const satisfies ReadonlyArray<keyof MinoStoreState>;

type Preferences = Pick<MinoStoreState, (typeof PERSISTED_FIELDS)[number]>;
type MinoStore = ReturnType<typeof createMinoStore>;

function pickPreferences(source: Partial<Preferences>): Partial<Preferences> {
  const saved = PERSISTED_FIELDS.filter((field) => source[field] != null);
  return Object.fromEntries(saved.map((field) => [field, source[field]]));
}

function read<T>(storage: Storage, key: string): T | null {
  try {
    const raw = storage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

function write(storage: Storage, key: string, value: unknown): void {
  try {
    storage.setItem(key, JSON.stringify(value));
  } catch (error) {
    console.warn(`Could not save ${key}`, error);
  }
}

function chosenWidth(width: number | undefined, former: number, { min }: { min: number }): number | undefined {
  return width === undefined || width === former ? undefined : Math.max(min, width);
}

function readPreferences(storage: Storage): Partial<Preferences> | null {
  const saved = read<Partial<Preferences>>(storage, PREFERENCES_KEY);
  if (saved) return saved;
  const former = read<Partial<Preferences>>(storage, FORMER_PREFERENCES_KEY);
  return (
    former && {
      ...former,
      sidebarWidth: chosenWidth(former.sidebarWidth, FORMER_SIDEBAR_WIDTH, SIDEBAR_WIDTH),
      panelWidth: chosenWidth(former.panelWidth, FORMER_PANEL_WIDTH, PANEL_WIDTH),
    }
  );
}

type Drafts = MinoStoreState["drafts"];

function changedKeys(next: Drafts, previous: Drafts): string[] {
  return Object.keys({ ...next, ...previous }).filter((key) => next[key] !== previous[key]);
}

function withDraft(drafts: Drafts, key: string, draft: ComposerDraft | undefined): Drafts {
  const { [key]: _, ...others } = drafts;
  return draft ? { ...others, [key]: draft } : others;
}

function persistDrafts(store: MinoStore, storage: Storage) {
  const unsaved = new Set<string>();
  let timer: ReturnType<typeof setTimeout> | undefined;
  let isAdopting = false;

  const save = () => {
    clearTimeout(timer);
    if (unsaved.size === 0) return;
    let drafts = read<Drafts>(storage, DRAFTS_KEY) ?? {};
    for (const key of unsaved) drafts = withDraft(drafts, key, store.getState().drafts[key]);
    unsaved.clear();
    write(storage, DRAFTS_KEY, drafts);
  };

  const adopt = () => {
    const saved = read<Drafts>(storage, DRAFTS_KEY) ?? {};
    let { drafts } = store.getState();
    for (const key of changedKeys(saved, drafts)) {
      const isSame = JSON.stringify(saved[key]) === JSON.stringify(drafts[key]);
      if (!isSame && !unsaved.has(key)) drafts = withDraft(drafts, key, saved[key]);
    }
    isAdopting = true;
    store.setState({ drafts });
    isAdopting = false;
  };

  adopt();
  store.subscribe((state, previous) => {
    if (isAdopting || state.drafts === previous.drafts) return;
    for (const key of changedKeys(state.drafts, previous.drafts)) unsaved.add(key);
    clearTimeout(timer);
    timer = setTimeout(save, DRAFT_SAVE_DELAY_MS);
  });
  return { save, adopt };
}

export function persistStore(store: MinoStore, storage: Storage) {
  const preferences = readPreferences(storage);
  if (preferences) store.setState(pickPreferences(preferences));

  store.subscribe((state, previous) => {
    if (PERSISTED_FIELDS.some((field) => state[field] !== previous[field])) {
      write(storage, PREFERENCES_KEY, pickPreferences(state));
    }
  });

  const drafts = persistDrafts(store, storage);
  return {
    saveDrafts: drafts.save,
    handleStorage: ({ key }: Pick<StorageEvent, "key">) => {
      if (key === DRAFTS_KEY) drafts.adopt();
    },
  };
}
