import { describe, expect, it } from "vitest";

import {
  CLOSED_PANEL,
  addTerminal,
  closeTab,
  dropTerminal,
  keepTerminals,
  remember,
  reviewedTurn,
  showChanges,
  stopReviewing,
  togglePanel,
  type SessionPanel,
} from "./panel-state";

const terminal = (id: string, number: number) => ({ id, session: "s1", number });

describe("togglePanel", () => {
  it("opens an empty panel on the changes", () => {
    expect(togglePanel(CLOSED_PANEL)).toEqual({
      isOpen: true,
      tabs: [{ kind: "changes", turn: null, path: null }],
      active: 0,
    });
  });

  it("keeps the tabs while the panel is hidden", () => {
    const open = addTerminal(CLOSED_PANEL, terminal("t1", 1));
    const hidden = togglePanel(open);
    expect(hidden.isOpen).toBe(false);
    expect(togglePanel(hidden)).toEqual(open);
  });
});

describe("showChanges", () => {
  it("points the one changes tab at a turn", () => {
    const panel = showChanges(addTerminal(togglePanel(CLOSED_PANEL), terminal("t1", 1)), 3, "a.ts");
    expect(panel.tabs).toHaveLength(2);
    expect(panel.active).toBe(0);
    expect(reviewedTurn(panel)).toBe(3);
  });

  it("adds a changes tab after the terminals when there is none", () => {
    const panel = showChanges(addTerminal(CLOSED_PANEL, terminal("t1", 1)), null, null);
    expect(panel.tabs.map(({ kind }) => kind)).toEqual(["terminal", "changes"]);
    expect(panel.active).toBe(1);
  });
});

describe("stopReviewing", () => {
  it("hides the panel when it shows the reviewed turn", () => {
    const panel = stopReviewing(showChanges(CLOSED_PANEL, 3, null));
    expect(panel.isOpen).toBe(false);
    expect(panel.tabs).toEqual([{ kind: "changes", turn: null, path: null }]);
  });

  it("leaves a terminal in front open", () => {
    const panel = stopReviewing(addTerminal(showChanges(CLOSED_PANEL, 3, null), terminal("t1", 1)));
    expect(panel.isOpen).toBe(true);
    expect(panel.tabs[0]).toEqual({ kind: "changes", turn: null, path: null });
  });
});

describe("closeTab", () => {
  const three: SessionPanel = [terminal("t1", 1), terminal("t2", 2), terminal("t3", 3)].reduce(
    addTerminal,
    CLOSED_PANEL,
  );

  it("moves to the next tab when the active one closes", () => {
    expect(closeTab({ ...three, active: 1 }, 1).active).toBe(1);
    expect(closeTab({ ...three, active: 2 }, 2).active).toBe(1);
  });

  it("keeps the active tab when an earlier one closes", () => {
    expect(closeTab({ ...three, active: 2 }, 0).active).toBe(1);
  });

  it("closes the panel with its last tab", () => {
    expect(closeTab(addTerminal(CLOSED_PANEL, terminal("t1", 1)), 0)).toEqual(CLOSED_PANEL);
  });
});

describe("keepTerminals", () => {
  it("drops tabs of terminals that are gone and adds ones opened elsewhere", () => {
    const panel = addTerminal(addTerminal(togglePanel(CLOSED_PANEL), terminal("t1", 1)), terminal("t2", 2));
    const kept = keepTerminals(panel, [terminal("t2", 2), terminal("t3", 3)]);
    expect(kept.tabs.map((tab) => (tab.kind === "terminal" ? tab.id : tab.kind))).toEqual(["changes", "t2", "t3"]);
    expect(kept.active).toBe(1);
  });

  it("returns the same panel when nothing changed", () => {
    const panel = addTerminal(CLOSED_PANEL, terminal("t1", 1));
    expect(keepTerminals(panel, [terminal("t1", 1)])).toBe(panel);
  });

  it("ignores a terminal that already left", () => {
    const panel = addTerminal(CLOSED_PANEL, terminal("t1", 1));
    expect(dropTerminal(panel, "t9")).toBe(panel);
  });
});

describe("remember", () => {
  it("keeps the most recent sessions", () => {
    let sessions: Readonly<Record<string, SessionPanel>> = {};
    for (let index = 0; index < 105; index++) {
      sessions = remember(sessions, `h/${index}`, CLOSED_PANEL);
    }
    sessions = remember(sessions, "h/10", CLOSED_PANEL);
    const keys = Object.keys(sessions);
    expect(keys).toHaveLength(100);
    expect(keys.at(-1)).toBe("h/10");
    expect(keys[0]).toBe("h/5");
    expect(keys).not.toContain("h/4");
  });
});
