import { useStore } from "zustand";
import { createMinoStore, type MinoStoreState } from "@mino/state";

const STORAGE_KEY = "mino-desktop-prefs-v1";
const DRAFTS_KEY = "mino-desktop-drafts-v1";

interface PersistedPrefs {
  sidebarShown?: boolean;
  sidebarWidth?: number;
  panelWidth?: number;
  place?: MinoStoreState["place"];
  lastChoice?: MinoStoreState["lastChoice"];
  groupBy?: MinoStoreState["groupBy"];
  sortBy?: MinoStoreState["sortBy"];
  showArchived?: boolean;
  density?: MinoStoreState["density"];
  theme?: MinoStoreState["theme"];
  highContrast?: boolean;
  externalEditor?: MinoStoreState["externalEditor"];
  notifyOnQuestion?: boolean;
  notifyOnFailed?: boolean;
  notifyOnFinished?: boolean;
  sessionPanels?: MinoStoreState["sessionPanels"];
  panelOrder?: string[];
}

export const minoStore = createMinoStore();

function hydrateFromStorage() {
  if (typeof window === "undefined" || !window.localStorage) return;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const prefs = JSON.parse(raw) as PersistedPrefs;
      minoStore.setState((s) => ({
        sidebarShown: prefs.sidebarShown ?? s.sidebarShown,
        sidebarWidth: prefs.sidebarWidth ?? s.sidebarWidth,
        panelWidth: prefs.panelWidth ?? s.panelWidth,
        place: prefs.place ?? s.place,
        lastChoice: prefs.lastChoice ?? s.lastChoice,
        groupBy: prefs.groupBy ?? s.groupBy,
        sortBy: prefs.sortBy ?? s.sortBy,
        showArchived: prefs.showArchived ?? s.showArchived,
        density: prefs.density ?? s.density,
        theme: prefs.theme ?? s.theme,
        highContrast: prefs.highContrast ?? s.highContrast,
        externalEditor: prefs.externalEditor ?? s.externalEditor,
        notifyOnQuestion: prefs.notifyOnQuestion ?? s.notifyOnQuestion,
        notifyOnFailed: prefs.notifyOnFailed ?? s.notifyOnFailed,
        notifyOnFinished: prefs.notifyOnFinished ?? s.notifyOnFinished,
        sessionPanels: prefs.sessionPanels ?? s.sessionPanels,
        panelOrder: prefs.panelOrder ?? s.panelOrder,
      }));
    }
    const rawDrafts = window.localStorage.getItem(DRAFTS_KEY);
    if (rawDrafts) {
      const drafts = JSON.parse(rawDrafts) as MinoStoreState["drafts"];
      minoStore.setState({ drafts });
    }
  } catch {
    // ignore corrupt storage
  }
}

hydrateFromStorage();

let draftTimer: ReturnType<typeof setTimeout> | null = null;
minoStore.subscribe((state, prev) => {
  if (typeof window === "undefined" || !window.localStorage) return;
  if (
    state.sidebarShown !== prev.sidebarShown ||
    state.sidebarWidth !== prev.sidebarWidth ||
    state.panelWidth !== prev.panelWidth ||
    state.place !== prev.place ||
    state.lastChoice !== prev.lastChoice ||
    state.groupBy !== prev.groupBy ||
    state.sortBy !== prev.sortBy ||
    state.showArchived !== prev.showArchived ||
    state.density !== prev.density ||
    state.theme !== prev.theme ||
    state.highContrast !== prev.highContrast ||
    state.externalEditor !== prev.externalEditor ||
    state.notifyOnQuestion !== prev.notifyOnQuestion ||
    state.notifyOnFailed !== prev.notifyOnFailed ||
    state.notifyOnFinished !== prev.notifyOnFinished ||
    state.sessionPanels !== prev.sessionPanels
  ) {
    try {
      const payload: PersistedPrefs = {
        sidebarShown: state.sidebarShown,
        sidebarWidth: state.sidebarWidth,
        panelWidth: state.panelWidth,
        place: state.place,
        lastChoice: state.lastChoice,
        groupBy: state.groupBy,
        sortBy: state.sortBy,
        showArchived: state.showArchived,
        density: state.density,
        theme: state.theme,
        highContrast: state.highContrast,
        externalEditor: state.externalEditor,
        notifyOnQuestion: state.notifyOnQuestion,
        notifyOnFailed: state.notifyOnFailed,
        notifyOnFinished: state.notifyOnFinished,
        sessionPanels: state.sessionPanels,
        panelOrder: state.panelOrder,
      };
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // ignore quota errors
    }
  }

  if (state.drafts !== prev.drafts) {
    if (draftTimer) clearTimeout(draftTimer);
    draftTimer = setTimeout(() => {
      try {
        window.localStorage.setItem(DRAFTS_KEY, JSON.stringify(minoStore.getState().drafts));
      } catch {
        // ignore quota errors
      }
    }, 400);
  }
});

export function useMino<T>(selector: (state: MinoStoreState) => T): T {
  return useStore(minoStore, selector);
}
