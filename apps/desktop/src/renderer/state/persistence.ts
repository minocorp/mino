import type { createMinoStore, MinoStoreState } from "@mino/state";

const PREFERENCES_KEY = "mino-desktop-prefs-v1";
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

export function persistStore(store: MinoStore, storage: Storage): () => void {
  const preferences = read<Partial<Preferences>>(storage, PREFERENCES_KEY);
  if (preferences) store.setState(pickPreferences(preferences));
  const drafts = read<MinoStoreState["drafts"]>(storage, DRAFTS_KEY);
  if (drafts) store.setState({ drafts });

  let draftTimer: ReturnType<typeof setTimeout> | undefined;
  const saveDrafts = () => {
    clearTimeout(draftTimer);
    write(storage, DRAFTS_KEY, store.getState().drafts);
  };

  store.subscribe((state, previous) => {
    if (PERSISTED_FIELDS.some((field) => state[field] !== previous[field])) {
      write(storage, PREFERENCES_KEY, pickPreferences(state));
    }
    if (state.drafts !== previous.drafts) {
      clearTimeout(draftTimer);
      draftTimer = setTimeout(saveDrafts, DRAFT_SAVE_DELAY_MS);
    }
  });
  return saveDrafts;
}
