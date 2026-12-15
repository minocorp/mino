import { AlignCenterIcon, AlignLeftIcon, AlignRightIcon, BoldIcon, ItalicIcon, UnderlineIcon } from "lucide-react";
import { fn } from "storybook/test";

import preview from "../../.storybook/preview";
import { ToggleGroup, ToggleGroupItem } from "./toggle-group";

const meta = preview.meta({
  title: "Inputs/ToggleGroup",
  component: ToggleGroup,
  args: {
    "aria-label": "Text formatting",
    onValueChange: fn(),
  },
  argTypes: {
    variant: { control: "select", options: ["default", "outline"] },
    size: { control: "select", options: ["sm", "default", "lg"] },
    orientation: { control: "select", options: ["horizontal", "vertical"] },
    spacing: { control: "number" },
    multiple: { control: "boolean" },
    disabled: { control: "boolean" },
  },
  render: (args) => (
    <ToggleGroup {...args}>
      <ToggleGroupItem value="bold" aria-label="Bold">
        <BoldIcon />
      </ToggleGroupItem>
      <ToggleGroupItem value="italic" aria-label="Italic">
        <ItalicIcon />
      </ToggleGroupItem>
      <ToggleGroupItem value="underline" aria-label="Underline">
        <UnderlineIcon />
      </ToggleGroupItem>
    </ToggleGroup>
  ),
});

export const Default = meta.story();

export const Outline = meta.story({ args: { variant: "outline" } });

export const Multiple = meta.story({
  args: { multiple: true, variant: "outline", defaultValue: ["bold", "italic"] },
});

export const Single = meta.story({
  args: { variant: "outline", defaultValue: ["bold"] },
});

export const Joined = meta.story({
  args: { variant: "outline", spacing: 0, defaultValue: ["italic"] },
});

export const Sizes = meta.story({
  render: (args) => (
    <div className="flex flex-col items-start gap-3">
      {(["sm", "default", "lg"] as const).map((size) => (
        <ToggleGroup key={size} {...args} size={size} variant="outline" aria-label={`Alignment ${size}`}>
          <ToggleGroupItem value="left" aria-label="Align left">
            <AlignLeftIcon />
          </ToggleGroupItem>
          <ToggleGroupItem value="center" aria-label="Align center">
            <AlignCenterIcon />
          </ToggleGroupItem>
          <ToggleGroupItem value="right" aria-label="Align right">
            <AlignRightIcon />
          </ToggleGroupItem>
        </ToggleGroup>
      ))}
    </div>
  ),
});

export const Vertical = meta.story({
  args: { orientation: "vertical", variant: "outline", spacing: 0 },
});

export const WithText = meta.story({
  args: { "aria-label": "Time range", variant: "outline", spacing: 0, defaultValue: ["today"] },
  render: (args) => (
    <ToggleGroup {...args}>
      <ToggleGroupItem value="today">Today</ToggleGroupItem>
      <ToggleGroupItem value="week">Week</ToggleGroupItem>
      <ToggleGroupItem value="month">Month</ToggleGroupItem>
    </ToggleGroup>
  ),
});

export const Disabled = meta.story({
  args: { disabled: true, variant: "outline" },
});
