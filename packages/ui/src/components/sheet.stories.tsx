import { fn } from "storybook/test";

import preview from "../../.storybook/preview";
import { Button } from "./button";
import { Input } from "./input";
import { Label } from "./label";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "./sheet";

const meta = preview.meta({
  title: "Overlays/Sheet",
  component: Sheet,
  args: { onOpenChange: fn() },
});

const sides = ["top", "right", "bottom", "left"] as const;

export const Default = meta.story({
  render: (args) => (
    <Sheet {...args}>
      <SheetTrigger render={<Button variant="outline" />}>Edit project</SheetTrigger>
      <SheetContent>
        <SheetHeader>
          <SheetTitle>Edit project</SheetTitle>
          <SheetDescription>
            Update the details for this project. Changes save when you press save.
          </SheetDescription>
        </SheetHeader>
        <div className="grid gap-3 px-4">
          <div className="grid gap-2">
            <Label htmlFor="project-title">Title</Label>
            <Input id="project-title" defaultValue="Website redesign" />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="project-due">Deadline</Label>
            <Input id="project-due" defaultValue="Friday, 3:00 PM" />
          </div>
        </div>
        <SheetFooter>
          <Button>Save changes</Button>
          <SheetClose render={<Button variant="outline" />}>Cancel</SheetClose>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  ),
});

export const DefaultOpen = meta.story({
  args: { defaultOpen: true },
  render: Default.input.render,
});

export const Sides = meta.story({
  render: (args) => (
    <div className="flex flex-wrap gap-2">
      {sides.map((side) => (
        <Sheet key={side} {...args}>
          <SheetTrigger render={<Button variant="outline" className="capitalize" />}>
            {side}
          </SheetTrigger>
          <SheetContent side={side}>
            <SheetHeader>
              <SheetTitle>Filters</SheetTitle>
              <SheetDescription>
                Opens from the {side} edge. Choose which items to show.
              </SheetDescription>
            </SheetHeader>
            <SheetFooter>
              <SheetClose render={<Button variant="outline" />}>Close</SheetClose>
            </SheetFooter>
          </SheetContent>
        </Sheet>
      ))}
    </div>
  ),
});

export const LeftOpen = meta.story({
  args: { defaultOpen: true },
  render: (args) => (
    <Sheet {...args}>
      <SheetTrigger render={<Button variant="outline" />}>Open navigation</SheetTrigger>
      <SheetContent side="left">
        <SheetHeader>
          <SheetTitle>Navigation</SheetTitle>
          <SheetDescription>Jump to projects, documents, or settings.</SheetDescription>
        </SheetHeader>
      </SheetContent>
    </Sheet>
  ),
});

export const WithoutCloseButton = meta.story({
  args: { defaultOpen: true },
  render: (args) => (
    <Sheet {...args}>
      <SheetTrigger render={<Button variant="outline" />}>Open</SheetTrigger>
      <SheetContent showCloseButton={false}>
        <SheetHeader>
          <SheetTitle>Daily summary</SheetTitle>
          <SheetDescription>3 updates today, 2 unread notifications, 1 mention.</SheetDescription>
        </SheetHeader>
        <SheetFooter>
          <SheetClose render={<Button />}>Done</SheetClose>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  ),
});
