import type { Meta, StoryObj } from "@storybook/react-vite";
import { minoPalettes, type MinoTokenName } from "@mino/tokens/src/generated/palettes";

const GROUPS: Array<{ title: string; matches: (name: string) => boolean }> = [
  { title: "Syntax", matches: (name) => name.startsWith("syntax-") },
  { title: "Charts", matches: (name) => name.startsWith("chart-") },
  { title: "Sidebar", matches: (name) => name.startsWith("sidebar") },
  { title: "States", matches: (name) => name.startsWith("state-") },
  { title: "Status", matches: (name) => /^(signal|destructive|success|warning|info)/.test(name) },
  { title: "Base", matches: () => true },
];

const NAMES = Object.keys(minoPalettes.dark) as MinoTokenName[];
const BY_GROUP = Map.groupBy(NAMES, (name) => GROUPS.find(({ matches }) => matches(name))?.title ?? "Base");

function Swatch({ name }: { name: MinoTokenName }) {
  return (
    <li className="flex items-center gap-2.5">
      <span className="size-9 shrink-0 rounded-md border" style={{ background: `var(--${name})` }} />
      <code className="truncate font-mono text-xs">{name}</code>
    </li>
  );
}

const meta: Meta = { title: "Foundations/Colors", parameters: { layout: "padded" } };
export default meta;

export const Colors: StoryObj = {
  render: () => (
    <div className="flex flex-col gap-8">
      {GROUPS.toReversed().map(({ title }) => (
        <section key={title}>
          <h2 className="mb-3 text-lg font-semibold">{title}</h2>
          <ul className="grid grid-cols-[repeat(auto-fill,minmax(14rem,1fr))] gap-3">
            {BY_GROUP.get(title)?.map((name) => (
              <Swatch key={name} name={name} />
            ))}
          </ul>
        </section>
      ))}
    </div>
  ),
};
