import { expect, fireEvent, fn, screen, userEvent, waitFor } from "storybook/test";

import preview from "../../.storybook/preview";
import { ActionMenu } from "./action-menu";

const meta = preview.meta({
  title: "Overlays/Action Menu",
  component: ActionMenu,
});

const area = "flex w-80 flex-col gap-3 rounded-lg border p-4 text-sm";
const review = fn();

export const Default = meta.story({
  args: {
    className: area,
    groups: [
      [
        { label: "Review", run: review },
        { label: "Copy path", run: fn() },
      ],
      [
        { label: "Undo messages and files", hint: "3 files", run: fn() },
        { label: "Delete", isDestructive: true, run: fn() },
      ],
    ],
    children: "Right click on this file",
  },
  play: async ({ canvas }) => {
    await fireEvent.contextMenu(canvas.getByText("Right click on this file"));
    await userEvent.click(await screen.findByRole("menuitem", { name: "Review" }));
    await expect(review).toHaveBeenCalled();
    await waitFor(() => expect(screen.queryByRole("menu")).toBeNull());
  },
});

export const LinksAndSelections = meta.story({
  args: {
    className: area,
    children: (
      <p className="select-text">
        Read the <a href="https://example.com/guide">guide</a> first.
      </p>
    ),
  },
  play: async ({ canvas }) => {
    const link = canvas.getByRole("link");
    window.getSelection()?.selectAllChildren(link);
    await fireEvent.contextMenu(link);
    const items = await screen.findAllByRole("menuitem");
    await expect(items.map((item) => item.textContent)).toEqual(["Open link", "Copy link", "Copy"]);
  },
});

export const NothingToDo = meta.story({
  args: { className: area, children: "Nothing to do here" },
  play: async ({ canvas }) => {
    const isShown = await fireEvent.contextMenu(canvas.getByText("Nothing to do here"));
    await expect(isShown).toBe(false);
    await expect(screen.queryByRole("menu")).toBeNull();
  },
});

export const TextFields = meta.story({
  args: {
    className: area,
    groups: [[{ label: "Copy path", run: fn() }]],
    children: <input aria-label="Name" className="rounded-md border px-2 py-1" />,
  },
  play: async ({ canvas }) => {
    const isShown = await fireEvent.contextMenu(canvas.getByRole("textbox"));
    await expect(isShown).toBe(true);
    await waitFor(() => expect(screen.queryByRole("menu")).toBeNull());
  },
});
