import { HeartIcon, ThumbsUpIcon } from "lucide-react";
import { fn } from "storybook/test";

import preview from "../../.storybook/preview";
import {
  Bubble,
  BubbleContent,
  BubbleGroup,
  BubbleReactions,
} from "./bubble";

const variants = [
  "default",
  "secondary",
  "muted",
  "tinted",
  "outline",
  "ghost",
  "destructive",
] as const;

const meta = preview.meta({
  title: "Chat/Bubble",
  component: Bubble,
  argTypes: {
    variant: { control: "select", options: [...variants] },
    align: { control: "select", options: ["start", "end"] },
  },
  args: { variant: "default", align: "start" },
});

export const Default = meta.story({
  render: (args) => (
    <Bubble {...args}>
      <BubbleContent>Can you send me the latest report?</BubbleContent>
    </Bubble>
  ),
});

export const Variants = meta.story({
  render: (args) => (
    <BubbleGroup>
      {variants.map((variant) => (
        <Bubble key={variant} {...args} variant={variant}>
          <BubbleContent>This is the {variant} bubble.</BubbleContent>
        </Bubble>
      ))}
    </BubbleGroup>
  ),
});

export const Alignment = meta.story({
  render: (args) => (
    <div className="flex flex-col gap-2">
      <Bubble {...args} align="start" variant="muted">
        <BubbleContent>You have 3 new messages today.</BubbleContent>
      </Bubble>
      <Bubble {...args} align="end">
        <BubbleContent>Show me the latest one.</BubbleContent>
      </Bubble>
    </div>
  ),
});

export const Interactive = meta.story({
  render: (args) => (
    <BubbleGroup>
      <Bubble {...args} variant="outline">
        <BubbleContent render={<button type="button" onClick={fn()} />}>
          Add to favorites
        </BubbleContent>
      </Bubble>
      <Bubble {...args} variant="secondary">
        <BubbleContent render={<a href="#details" />}>View details</BubbleContent>
      </Bubble>
    </BubbleGroup>
  ),
});

export const WithReactions = meta.story({
  render: (args) => (
    <div className="flex flex-col gap-8 pt-6 pb-4">
      <Bubble {...args} variant="muted">
        <BubbleContent>Your appointment is confirmed.</BubbleContent>
        <BubbleReactions side="bottom" align="end">
          <ThumbsUpIcon className="size-3.5" aria-label="Thumbs up" />
        </BubbleReactions>
      </Bubble>
      <Bubble {...args} variant="tinted">
        <BubbleContent>Your preferences were saved.</BubbleContent>
        <BubbleReactions side="top" align="start">
          <HeartIcon className="size-3.5" aria-label="Heart" />
          <span>2</span>
        </BubbleReactions>
      </Bubble>
    </div>
  ),
});
