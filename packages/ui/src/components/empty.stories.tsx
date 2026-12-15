import { BellOffIcon, FileIcon, FolderIcon, SearchXIcon } from "lucide-react";

import preview from "../../.storybook/preview";
import { Button } from "./button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "./empty";

const meta = preview.meta({
  title: "Display/Empty",
  component: Empty,
  decorators: [
    (Story) => (
      <div className="w-[32rem]">
        <Story />
      </div>
    ),
  ],
});

export const Default = meta.story({
  render: (args) => (
    <Empty {...args} className="border">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <FileIcon />
        </EmptyMedia>
        <EmptyTitle>No documents</EmptyTitle>
        <EmptyDescription>
          Documents you create or receive will show up here.
        </EmptyDescription>
      </EmptyHeader>
      <EmptyContent>
        <Button variant="outline">Refresh</Button>
      </EmptyContent>
    </Empty>
  ),
});

export const NoProjects = meta.story({
  render: () => (
    <Empty className="border">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <FolderIcon />
        </EmptyMedia>
        <EmptyTitle>No projects yet</EmptyTitle>
        <EmptyDescription>
          Create your first project to get started, or import an existing one.
        </EmptyDescription>
      </EmptyHeader>
      <EmptyContent>
        <div className="flex gap-2">
          <Button>Create project</Button>
          <Button variant="outline">Import project</Button>
        </div>
      </EmptyContent>
    </Empty>
  ),
});

export const NoResults = meta.story({
  render: () => (
    <Empty className="border border-dashed">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <SearchXIcon />
        </EmptyMedia>
        <EmptyTitle>No results</EmptyTitle>
        <EmptyDescription>
          Nothing matches "budget". Try a different keyword.
        </EmptyDescription>
      </EmptyHeader>
    </Empty>
  ),
});

export const DefaultMedia = meta.story({
  render: () => (
    <Empty>
      <EmptyHeader>
        <EmptyMedia>
          <BellOffIcon className="size-8 text-muted-foreground" />
        </EmptyMedia>
        <EmptyTitle>No notifications</EmptyTitle>
        <EmptyDescription>You are all caught up for today.</EmptyDescription>
      </EmptyHeader>
    </Empty>
  ),
});
