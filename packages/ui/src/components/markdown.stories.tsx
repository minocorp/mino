import { expect } from "storybook/test";

import preview from "../../.storybook/preview";
import { Markdown } from "./markdown";

const answer = `The discount was rounded before tax was added, so **one cent** was lost. Both now go through \`roundCents\` once.

## What changed

1. \`total.ts\` keeps the exact amount until the end.
2. \`discount.ts\` returns a plain number.

- Every cart test passes.
- See [the rounding guide](https://example.com/rounding) for the rule.

\`\`\`ts
export function cartTotal(cart: Cart): number {
  return roundCents(subtotalOf(cart) * (1 + taxRate));
}
\`\`\`

| Case     | Before | After |
| -------- | ------ | ----- |
| Discount | 72.18  | 72.17 |

> Refunds still round on their own.`;

const meta = preview.meta({
  title: "Chat/Markdown",
  component: Markdown,
  args: { children: answer },
  decorators: [
    (Story) => (
      <div className="w-xl">
        <Story />
      </div>
    ),
  ],
});

export const Default = meta.story();

export const PlainText = meta.story({
  args: { children: "Nothing to format here, just one sentence." },
});

export const FilePath = meta.story({
  args: { children: "Created [total.ts](/Users/me/shop/src/total.ts)." },
  play: async ({ canvas }) => {
    await expect(canvas.getByTitle("/Users/me/shop/src/total.ts")).toBeVisible();
    await expect(canvas.queryByRole("link")).toBeNull();
  },
});

export const UnknownLanguage = meta.story({
  args: { children: "```nonsense\nkeep this as it is\n```" },
});

export const ListAcrossBlankLines = meta.story({
  args: { children: "1. Read the cart\n\n2. Round once\n\n   Only at the end.\n\n```ts\nconst a = 1\n\nconst b = 2\n```" },
  play: async ({ canvas, canvasElement }) => {
    const second = canvas.getByText("Round once").closest("ol");
    await expect(second?.getAttribute("start")).toBe("2");
    await expect(canvas.getByText("Only at the end.").closest("pre")).toBeNull();
    await expect(canvasElement.querySelectorAll("pre")).toHaveLength(1);
  },
});

export const RemoteImage = meta.story({
  args: { children: "![the chart](https://example.com/chart.png)" },
  play: async ({ canvas, canvasElement }) => {
    await expect(canvas.getByRole("link", { name: "the chart" })).toBeVisible();
    await expect(canvasElement.querySelector("img")).toBeNull();
  },
});
