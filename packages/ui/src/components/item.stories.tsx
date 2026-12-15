import {
  BellIcon,
  CalendarIcon,
  ChevronRightIcon,
  MailIcon,
  StickyNoteIcon,
} from "lucide-react";

import preview from "../../.storybook/preview";
import { Badge } from "./badge";
import { Button } from "./button";
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemFooter,
  ItemGroup,
  ItemHeader,
  ItemMedia,
  ItemSeparator,
  ItemTitle,
} from "./item";

const meta = preview.meta({
  title: "Display/Item",
  component: Item,
  argTypes: {
    variant: { control: "select", options: ["default", "outline", "muted"] },
    size: { control: "select", options: ["default", "sm", "xs"] },
  },
  decorators: [
    (Story) => (
      <div className="w-[28rem]">
        <Story />
      </div>
    ),
  ],
});

export const Default = meta.story({
  render: (args) => (
    <Item {...args} variant="outline">
      <ItemMedia variant="icon">
        <BellIcon />
      </ItemMedia>
      <ItemContent>
        <ItemTitle>Team sync</ItemTitle>
        <ItemDescription>Sunday at 18:00, repeats weekly.</ItemDescription>
      </ItemContent>
      <ItemActions>
        <Button size="sm" variant="outline">
          Schedule
        </Button>
      </ItemActions>
    </Item>
  ),
});

export const Variants = meta.story({
  render: () => (
    <div className="flex flex-col gap-3">
      <Item variant="default">
        <ItemContent>
          <ItemTitle>Default</ItemTitle>
          <ItemDescription>Transparent border, no background.</ItemDescription>
        </ItemContent>
      </Item>
      <Item variant="outline">
        <ItemContent>
          <ItemTitle>Outline</ItemTitle>
          <ItemDescription>Visible border for grouped lists.</ItemDescription>
        </ItemContent>
      </Item>
      <Item variant="muted">
        <ItemContent>
          <ItemTitle>Muted</ItemTitle>
          <ItemDescription>Subtle background for secondary info.</ItemDescription>
        </ItemContent>
      </Item>
    </div>
  ),
});

export const Sizes = meta.story({
  render: () => (
    <div className="flex flex-col gap-3">
      <Item variant="outline" size="default">
        <ItemContent>
          <ItemTitle>Default size</ItemTitle>
          <ItemDescription>Review the quarterly budget.</ItemDescription>
        </ItemContent>
      </Item>
      <Item variant="outline" size="sm">
        <ItemContent>
          <ItemTitle>Small size</ItemTitle>
          <ItemDescription>Review the quarterly budget.</ItemDescription>
        </ItemContent>
      </Item>
      <Item variant="outline" size="xs">
        <ItemContent>
          <ItemTitle>Extra small size</ItemTitle>
          <ItemDescription>Review the quarterly budget.</ItemDescription>
        </ItemContent>
      </Item>
    </div>
  ),
});

export const AsLink = meta.story({
  render: () => (
    <Item variant="outline" render={<a href="#messages" />}>
      <ItemMedia variant="icon">
        <MailIcon />
      </ItemMedia>
      <ItemContent>
        <ItemTitle>Order confirmation</ItemTitle>
        <ItemDescription>Your order has been confirmed.</ItemDescription>
      </ItemContent>
      <ItemActions>
        <ChevronRightIcon className="size-4" />
      </ItemActions>
    </Item>
  ),
});

export const WithHeaderAndFooter = meta.story({
  render: () => (
    <Item variant="outline">
      <ItemHeader>
        <Badge variant="info">Meeting</Badge>
        <span className="text-xs text-muted-foreground">14:00</span>
      </ItemHeader>
      <ItemMedia variant="icon">
        <CalendarIcon />
      </ItemMedia>
      <ItemContent>
        <ItemTitle>Design sync</ItemTitle>
        <ItemDescription>Weekly check-in with the design team.</ItemDescription>
      </ItemContent>
      <ItemFooter>
        <span className="text-xs text-muted-foreground">Room 4B</span>
        <Button size="xs" variant="ghost">
          Join
        </Button>
      </ItemFooter>
    </Item>
  ),
});

export const Group = meta.story({
  render: () => (
    <ItemGroup>
      <Item>
        <ItemMedia variant="icon">
          <StickyNoteIcon />
        </ItemMedia>
        <ItemContent>
          <ItemTitle>Meeting notes</ItemTitle>
          <ItemDescription>Updated 2 hours ago</ItemDescription>
        </ItemContent>
      </Item>
      <ItemSeparator />
      <Item>
        <ItemMedia variant="icon">
          <StickyNoteIcon />
        </ItemMedia>
        <ItemContent>
          <ItemTitle>Project checklist</ItemTitle>
          <ItemDescription>Updated yesterday</ItemDescription>
        </ItemContent>
      </Item>
      <ItemSeparator />
      <Item>
        <ItemMedia variant="icon">
          <StickyNoteIcon />
        </ItemMedia>
        <ItemContent>
          <ItemTitle>Meeting notes</ItemTitle>
          <ItemDescription>Updated last week</ItemDescription>
        </ItemContent>
      </Item>
    </ItemGroup>
  ),
});
