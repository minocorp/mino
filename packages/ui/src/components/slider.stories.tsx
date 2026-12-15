import { fn } from "storybook/test";

import preview from "../../.storybook/preview";
import { Label } from "./label";
import { Slider } from "./slider";

const meta = preview.meta({
  title: "Inputs/Slider",
  component: Slider,
  args: {
    defaultValue: [40],
    min: 0,
    max: 100,
    step: 1,
    "aria-label": "Volume",
    onValueChange: fn(),
  },
  argTypes: {
    orientation: { control: "select", options: ["horizontal", "vertical"] },
    disabled: { control: "boolean" },
    min: { control: "number" },
    max: { control: "number" },
    step: { control: "number" },
  },
  decorators: [
    (Story) => (
      <div className="w-80">
        <Story />
      </div>
    ),
  ],
});

export const Default = meta.story();

export const Range = meta.story({
  args: {
    defaultValue: [20, 70],
    "aria-label": "Working hours",
    thumbLabels: ["Start hour", "End hour"],
  },
});

export const Steps = meta.story({
  args: { defaultValue: [30], step: 15, min: 0, max: 120, "aria-label": "Snooze minutes" },
});

export const Disabled = meta.story({ args: { disabled: true } });

export const Vertical = meta.story({
  args: { orientation: "vertical" },
  decorators: [
    (Story) => (
      <div className="h-48">
        <Story />
      </div>
    ),
  ],
});

export const WithLabel = meta.story({
  render: (args) => (
    <div className="flex flex-col gap-3">
      <Label id="focus-label">Focus session length</Label>
      <Slider {...args} aria-label={undefined} aria-labelledby="focus-label" defaultValue={[25]} min={5} max={90} step={5} />
    </div>
  ),
});
