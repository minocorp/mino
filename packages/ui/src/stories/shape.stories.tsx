import type { Meta, StoryObj } from "@storybook/react-vite";

const RADII = ["rounded-sm", "rounded-md", "rounded-lg", "rounded-xl", "rounded-2xl"];
const SHADOWS = ["shadow-sm", "shadow-md", "shadow-lg"];

function Samples({ names }: { names: string[] }) {
  return (
    <div className="flex gap-6">
      {names.map((name) => (
        <div key={name} className={`flex h-24 w-32 items-center justify-center bg-popover font-mono text-xs ${name}`}>
          {name}
        </div>
      ))}
    </div>
  );
}

const meta: Meta = { title: "Foundations/Shape" };
export default meta;

export const Radius: StoryObj = { render: () => <Samples names={RADII} /> };
export const Shadow: StoryObj = { render: () => <Samples names={SHADOWS} /> };
