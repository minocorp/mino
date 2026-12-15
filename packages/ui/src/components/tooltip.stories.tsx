import { PlusIcon, SettingsIcon } from "lucide-react";

import preview from "../../.storybook/preview";
import { Button } from "./button";
import { Kbd } from "./kbd";
import { Tooltip, TooltipContent, TooltipTrigger } from "./tooltip";

const meta = preview.meta({
  title: "Overlays/Tooltip",
  component: Tooltip,
});

export const Default = meta.story({
  render: (args) => (
    <Tooltip {...args}>
      <TooltipTrigger render={<Button variant="outline" size="icon" aria-label="Add item" />}>
        <PlusIcon />
      </TooltipTrigger>
      <TooltipContent>Add item</TooltipContent>
    </Tooltip>
  ),
});

export const DefaultOpen = meta.story({
  args: { defaultOpen: true },
  render: Default.input.render,
});

export const WithShortcut = meta.story({
  args: { defaultOpen: true },
  render: (args) => (
    <Tooltip {...args}>
      <TooltipTrigger render={<Button variant="outline" size="icon" aria-label="Settings" />}>
        <SettingsIcon />
      </TooltipTrigger>
      <TooltipContent>
        Open settings <Kbd>,</Kbd>
      </TooltipContent>
    </Tooltip>
  ),
});

export const Sides = meta.story({
  render: (args) => (
    <div className="flex flex-wrap gap-2">
      {(["top", "right", "bottom", "left"] as const).map((side) => (
        <Tooltip key={side} {...args}>
          <TooltipTrigger render={<Button variant="outline" className="capitalize" />}>
            {side}
          </TooltipTrigger>
          <TooltipContent side={side}>Shown on the {side}</TooltipContent>
        </Tooltip>
      ))}
    </div>
  ),
});
