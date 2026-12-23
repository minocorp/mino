import type { Meta, StoryObj } from "@storybook/react-vite";

const SIZES = [
  { name: "text-lg", use: "Titles", className: "text-lg font-semibold" },
  { name: "text-base", use: "Reading text", className: "text-base" },
  { name: "text-sm", use: "Controls and menus", className: "text-sm" },
  { name: "text-xs", use: "Labels and details", className: "text-xs" },
  { name: "text-2xs", use: "Counts and captions", className: "text-2xs" },
  { name: "font-mono text-xs", use: "Code and paths", className: "font-mono text-xs" },
];

const meta: Meta = { title: "Foundations/Typography" };
export default meta;

export const Typography: StoryObj = {
  render: () => (
    <dl className="grid grid-cols-[auto_1fr] items-baseline gap-x-8 gap-y-5">
      {SIZES.map(({ name, use, className }) => (
        <div key={name} className="contents">
          <dt className="font-mono text-xs text-muted-foreground">{name}</dt>
          <dd className={className}>{use}: 여러 에이전트를 한 창에서 The quick brown fox 0123456789</dd>
        </div>
      ))}
    </dl>
  ),
};
