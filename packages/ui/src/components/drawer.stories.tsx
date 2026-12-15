import { fn } from "storybook/test";

import preview from "../../.storybook/preview";
import { Button } from "./button";
import {
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from "./drawer";

const meta = preview.meta({
  title: "Overlays/Drawer",
  component: Drawer,
  args: { onOpenChange: fn() },
  argTypes: {
    swipeDirection: {
      control: "select",
      options: ["down", "up", "left", "right"],
    },
    showSwipeHandle: { control: "boolean" },
  },
});

export const Default = meta.story({
  render: (args) => (
    <Drawer {...args}>
      <DrawerTrigger render={<Button variant="outline" />}>Schedule delivery</DrawerTrigger>
      <DrawerContent>
        <DrawerHeader>
          <DrawerTitle>Schedule delivery</DrawerTitle>
          <DrawerDescription>Choose when the message should be sent.</DrawerDescription>
        </DrawerHeader>
        <div className="grid gap-2 p-4">
          <Button variant="secondary">In 15 minutes</Button>
          <Button variant="secondary">In 1 hour</Button>
          <Button variant="secondary">Tomorrow morning</Button>
        </div>
        <DrawerFooter>
          <DrawerClose render={<Button variant="outline" />}>Cancel</DrawerClose>
        </DrawerFooter>
      </DrawerContent>
    </Drawer>
  ),
});

export const DefaultOpen = meta.story({
  args: { defaultOpen: true },
  render: Default.input.render,
});

export const WithSwipeHandle = meta.story({
  args: { defaultOpen: true, showSwipeHandle: true },
  render: Default.input.render,
});

export const Directions = meta.story({
  render: (args) => (
    <div className="flex flex-wrap gap-2">
      {(["down", "up", "left", "right"] as const).map((direction) => (
        <Drawer key={direction} {...args} swipeDirection={direction}>
          <DrawerTrigger render={<Button variant="outline" className="capitalize" />}>
            {direction}
          </DrawerTrigger>
          <DrawerContent>
            <DrawerHeader>
              <DrawerTitle>Quick capture</DrawerTitle>
              <DrawerDescription>
                Swipe {direction} to dismiss this drawer.
              </DrawerDescription>
            </DrawerHeader>
            <DrawerFooter>
              <DrawerClose render={<Button variant="outline" />}>Close</DrawerClose>
            </DrawerFooter>
          </DrawerContent>
        </Drawer>
      ))}
    </div>
  ),
});

export const RightOpen = meta.story({
  args: { defaultOpen: true, swipeDirection: "right" },
  render: (args) => (
    <Drawer {...args}>
      <DrawerTrigger render={<Button variant="outline" />}>Open details</DrawerTrigger>
      <DrawerContent>
        <DrawerHeader>
          <DrawerTitle>Details</DrawerTitle>
          <DrawerDescription>A summary of your week.</DrawerDescription>
        </DrawerHeader>
        <div className="flex flex-col gap-2 p-4 text-sm text-muted-foreground">
          <p>Your first meeting starts at 10:00 AM.</p>
          <p>Your weekly review is on Friday.</p>
        </div>
        <DrawerFooter>
          <DrawerClose render={<Button variant="outline" />}>Close</DrawerClose>
        </DrawerFooter>
      </DrawerContent>
    </Drawer>
  ),
});
