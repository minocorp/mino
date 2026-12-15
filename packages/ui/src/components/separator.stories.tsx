import preview from "../../.storybook/preview";
import { Separator } from "./separator";

const meta = preview.meta({
  title: "Display/Separator",
  component: Separator,
  argTypes: {
    orientation: { control: "select", options: ["horizontal", "vertical"] },
  },
});

export const Horizontal = meta.story({
  render: (args) => (
    <div className="w-72">
      <div className="space-y-1">
        <h4 className="text-sm font-medium">Design system</h4>
        <p className="text-sm text-muted-foreground">
          A library of reusable components.
        </p>
      </div>
      <Separator {...args} orientation="horizontal" className="my-4" />
      <p className="text-sm">3 updates today</p>
    </div>
  ),
});

export const Vertical = meta.story({
  render: (args) => (
    <div className="flex h-5 items-center gap-4 text-sm">
      <span>Home</span>
      <Separator {...args} orientation="vertical" />
      <span>Projects</span>
      <Separator {...args} orientation="vertical" />
      <span>Documents</span>
    </div>
  ),
});
