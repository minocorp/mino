import { CalendarIcon } from "lucide-react";

import preview from "../../.storybook/preview";
import { Avatar, AvatarFallback } from "./avatar";
import { Button } from "./button";
import { HoverCard, HoverCardContent, HoverCardTrigger } from "./hover-card";

const meta = preview.meta({
  title: "Overlays/Hover Card",
  component: HoverCard,
});

export const Default = meta.story({
  render: (args) => (
    <HoverCard {...args}>
      <HoverCardTrigger render={<Button variant="link" />}>@dana</HoverCardTrigger>
      <HoverCardContent>
        <div className="flex gap-3">
          <Avatar>
            <AvatarFallback>DK</AvatarFallback>
          </Avatar>
          <div className="flex flex-col gap-1">
            <h4 className="text-sm font-semibold">Dana Kim</h4>
            <p className="text-sm text-muted-foreground">
              Product designer. Shared 3 files and 12 messages with you.
            </p>
            <div className="flex items-center gap-2 pt-1 text-xs text-muted-foreground">
              <CalendarIcon className="size-3.5" />
              Last message on Dec 12
            </div>
          </div>
        </div>
      </HoverCardContent>
    </HoverCard>
  ),
});

export const DefaultOpen = meta.story({
  args: { defaultOpen: true },
  render: Default.input.render,
});

export const Sides = meta.story({
  args: { defaultOpen: true },
  render: (args) => (
    <div className="p-32">
      <HoverCard {...args}>
        <HoverCardTrigger render={<Button variant="link" />}>Weekly report</HoverCardTrigger>
        <HoverCardContent side="right">
          <p className="text-sm text-muted-foreground">
            Every Friday at 4:00 PM. A summary of recent activity is sent to your team.
          </p>
        </HoverCardContent>
      </HoverCard>
    </div>
  ),
});
