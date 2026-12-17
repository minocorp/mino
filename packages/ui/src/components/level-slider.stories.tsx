import { useState } from "react";

import preview from "../../.storybook/preview";
import { LevelSlider } from "./level-slider";

const levels = ["Low", "Medium", "High", "Extra high", "Max"];

const meta = preview.meta({
  title: "Inputs/LevelSlider",
  component: LevelSlider,
  args: { levels, value: 2, "aria-label": "Effort", onValueChange: () => undefined },
  decorators: [
    (Story) => (
      <div className="w-56">
        <Story />
      </div>
    ),
  ],
});

export const Default = meta.story();

export const Lowest = meta.story({ args: { value: 0 } });

export const Highest = meta.story({ args: { value: 4 } });

export const TwoLevels = meta.story({ args: { levels: ["Low", "High"], value: 1 } });

export const WithLabel = meta.story({
  render: function Render(args) {
    const [value, setValue] = useState(args.value);
    return (
      <div className="space-y-2">
        <div className="flex justify-between text-sm">
          <span className="text-muted-foreground">Effort</span>
          <span className="font-medium">{args.levels[value]}</span>
        </div>
        <LevelSlider {...args} value={value} onValueChange={setValue} />
      </div>
    );
  },
});
