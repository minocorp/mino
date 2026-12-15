import { fn } from "storybook/test";

import preview from "../../.storybook/preview";
import { Button } from "./button";
import { Input } from "./input";
import { Label } from "./label";
import {
  Popover,
  PopoverContent,
  PopoverDescription,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from "./popover";

const meta = preview.meta({
  title: "Overlays/Popover",
  component: Popover,
  args: { onOpenChange: fn() },
});

export const Default = meta.story({
  render: (args) => (
    <Popover {...args}>
      <PopoverTrigger render={<Button variant="outline" />}>Notification time</PopoverTrigger>
      <PopoverContent>
        <PopoverHeader>
          <PopoverTitle>Notification time</PopoverTitle>
          <PopoverDescription>Set when you want to be notified.</PopoverDescription>
        </PopoverHeader>
        <div className="grid gap-2">
          <Label htmlFor="remind-at">Time</Label>
          <Input id="remind-at" defaultValue="Tomorrow, 9:00 AM" />
        </div>
      </PopoverContent>
    </Popover>
  ),
});

export const DefaultOpen = meta.story({
  args: { defaultOpen: true },
  render: Default.input.render,
});

export const Sides = meta.story({
  args: { defaultOpen: true },
  render: (args) => (
    <div className="p-40">
      <Popover {...args}>
        <PopoverTrigger render={<Button variant="outline" />}>Open on the right</PopoverTrigger>
        <PopoverContent side="right" align="start">
          <PopoverHeader>
            <PopoverTitle>Tip</PopoverTitle>
            <PopoverDescription>
              Press Cmd+K anywhere to open the command menu without leaving what you are doing.
            </PopoverDescription>
          </PopoverHeader>
        </PopoverContent>
      </Popover>
    </div>
  ),
});
