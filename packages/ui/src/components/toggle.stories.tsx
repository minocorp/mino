import { BoldIcon, BookmarkIcon, ItalicIcon } from "lucide-react";
import { fn } from "storybook/test";

import preview from "../../.storybook/preview";
import { Toggle } from "./toggle";

const meta = preview.meta({
  title: "Inputs/Toggle",
  component: Toggle,
  args: { "aria-label": "Pin note", onPressedChange: fn() },
  argTypes: {
    variant: { control: "select", options: ["default", "outline"] },
    size: { control: "select", options: ["sm", "default", "lg"] },
    disabled: { control: "boolean" },
    pressed: { control: "boolean" },
    defaultPressed: { control: "boolean" },
  },
  render: (args) => (
    <Toggle {...args}>
      <BookmarkIcon />
    </Toggle>
  ),
});

export const Default = meta.story();

export const Pressed = meta.story({ args: { defaultPressed: true } });

export const Outline = meta.story({ args: { variant: "outline" } });

export const Variants = meta.story({
  render: (args) => (
    <div className="flex items-center gap-2">
      <Toggle {...args} variant="default" aria-label="Bold default">
        <BoldIcon />
      </Toggle>
      <Toggle {...args} variant="outline" aria-label="Bold outline">
        <BoldIcon />
      </Toggle>
    </div>
  ),
});

export const Sizes = meta.story({
  render: (args) => (
    <div className="flex items-center gap-2">
      <Toggle {...args} size="sm" variant="outline" aria-label="Small">
        <ItalicIcon />
      </Toggle>
      <Toggle {...args} size="default" variant="outline" aria-label="Default">
        <ItalicIcon />
      </Toggle>
      <Toggle {...args} size="lg" variant="outline" aria-label="Large">
        <ItalicIcon />
      </Toggle>
    </div>
  ),
});

export const WithText = meta.story({
  args: { "aria-label": undefined, variant: "outline" },
  render: (args) => (
    <Toggle {...args}>
      <BookmarkIcon />
      Pin
    </Toggle>
  ),
});

export const Disabled = meta.story({ args: { disabled: true } });
