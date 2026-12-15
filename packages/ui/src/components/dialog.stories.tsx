import { fn } from "storybook/test";

import preview from "../../.storybook/preview";
import { Button } from "./button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "./dialog";
import { Input } from "./input";
import { Label } from "./label";

const meta = preview.meta({
  title: "Overlays/Dialog",
  component: Dialog,
  args: { onOpenChange: fn() },
});

export const Default = meta.story({
  render: (args) => (
    <Dialog {...args}>
      <DialogTrigger render={<Button variant="outline" />}>New project</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>New project</DialogTitle>
          <DialogDescription>
            Give your project a name to get started.
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-3">
          <Label htmlFor="project-name">Project name</Label>
          <Input id="project-name" placeholder="Untitled project" />
        </div>
        <DialogFooter>
          <DialogClose render={<Button variant="outline" />}>Cancel</DialogClose>
          <Button>Create project</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  ),
});

export const DefaultOpen = meta.story({
  args: { defaultOpen: true },
  render: Default.input.render,
});

export const WithoutCloseButton = meta.story({
  args: { defaultOpen: true },
  render: (args) => (
    <Dialog {...args}>
      <DialogTrigger render={<Button variant="outline" />}>Archive files</DialogTrigger>
      <DialogContent showCloseButton={false}>
        <DialogHeader>
          <DialogTitle>Archive files</DialogTitle>
          <DialogDescription>
            Everything older than 30 days moves to the archive. You can still search it.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter showCloseButton>
          <Button>Archive 128 files</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  ),
});

export const Controlled = meta.story({
  render: (args) => (
    <Dialog {...args}>
      <DialogTrigger render={<Button />}>Add note</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Add note</DialogTitle>
          <DialogDescription>
            Write a short note to attach to this project.
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-3">
          <Label htmlFor="note-text">Note</Label>
          <Input id="note-text" placeholder="Write something..." />
        </div>
        <DialogFooter showCloseButton>
          <Button>Save note</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  ),
});
