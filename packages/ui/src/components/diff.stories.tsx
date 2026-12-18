import { expect } from "storybook/test";

import preview from "../../.storybook/preview";
import { Diff, type DiffLine } from "./diff";

const lines: DiffLine[] = [
  { kind: "context", number: 1, text: 'import { roundCents } from "../money/round"' },
  { kind: "removed", text: "const discounted = roundCents(subtotal - discount)" },
  { kind: "removed", text: "return roundCents(discounted * (1 + taxRate))" },
  { kind: "added", number: 2, text: "const taxed = (subtotal - discount) * (1 + taxRate)" },
  { kind: "added", number: 3, text: "return roundCents(taxed)" },
  { kind: "gap", text: "" },
  { kind: "context", number: 24, text: "export function subtotalOf(cart: Cart): number {" },
  {
    kind: "added",
    number: 25,
    text: "  return cart.items.reduce((sum, item) => sum + item.price * item.quantity, 0)",
  },
  { kind: "context", number: 26, text: "}" },
];

const manyLines: DiffLine[] = Array.from({ length: 3000 }, (_, index) => ({
  kind: index % 7 === 0 ? "added" : "context",
  number: index + 1,
  text: `const value${index} = compute(${index})`,
}));

const meta = preview.meta({
  title: "Chat/Diff",
  component: Diff,
  args: { lines, language: "typescript" },
  decorators: [
    (Story) => (
      <div className="w-lg">
        <Story />
      </div>
    ),
  ],
});

export const Default = meta.story();

export const PlainText = meta.story({ args: { language: "text" } });

export const Narrow = meta.story({
  decorators: [
    (Story) => (
      <div className="w-72">
        <Story />
      </div>
    ),
  ],
});

export const Large = meta.story({
  args: { lines: manyLines },
  decorators: [
    (Story) => (
      <div tabIndex={0} className="h-96 w-lg overflow-y-auto">
        <Story />
      </div>
    ),
  ],
  play: async ({ canvasElement }) => {
    const rendered = canvasElement.querySelectorAll("[data-slot=diff-line]").length;
    await expect(rendered).toBeGreaterThan(0);
    await expect(rendered).toBeLessThan(manyLines.length / 4);
  },
});
