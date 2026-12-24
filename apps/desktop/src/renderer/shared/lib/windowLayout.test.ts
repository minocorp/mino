import { expect, test } from "bun:test";

import { layoutFor, MIN_CHAT_WIDTH } from "./windowLayout";

const WIDTHS = Array.from({ length: 1700 }, (_, index) => 380 + index);
const at = (windowWidth: number, isPanelOpen = true) =>
  layoutFor({
    windowWidth,
    isSidebarShown: true,
    sidebarWidth: 272,
    isPanelOpen,
    isPanelMaximized: false,
    panelWidth: 460,
  });

test("the chat keeps its smallest width at every window width", () => {
  for (const width of WIDTHS) {
    const { dockedSidebarWidth, isSinglePane, panelWidth } = at(width);
    if (isSinglePane) continue;
    const sidebar = dockedSidebarWidth === null ? 9 : dockedSidebarWidth + 1;
    expect(width - 9 - sidebar - 1 - panelWidth).toBeGreaterThanOrEqual(MIN_CHAT_WIDTH);
  }
});

test("a narrower window never brings back what a wider one put away", () => {
  for (const isPanelOpen of [true, false]) {
    const stages = WIDTHS.map((width) => {
      const { canDockSidebar, isSinglePane } = at(width, isPanelOpen);
      return Number(canDockSidebar) + Number(!isSinglePane);
    });
    expect(stages).toEqual([...stages].sort());
  }
});

test("the sidebar gives way before the chat and the panel", () => {
  expect(at(1024)).toMatchObject({ canDockSidebar: true, isSinglePane: false });
  expect(at(853)).toMatchObject({ canDockSidebar: false, isSinglePane: false });
  expect(at(640)).toMatchObject({ canDockSidebar: false, isSinglePane: true });
});
