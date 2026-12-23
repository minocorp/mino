import type { Meta, StoryObj } from "@storybook/react-vite";
import { CircleAlert, Inbox } from "lucide-react";

import { Alert, AlertDescription, AlertTitle } from "@mino/ui/components/alert";
import { Button } from "@mino/ui/components/button";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@mino/ui/components/empty";
import { Skeleton } from "@mino/ui/components/skeleton";
import { Spinner } from "@mino/ui/components/spinner";
import { toast, Toaster } from "@mino/ui/components/toast";

const TYPES = ["success", "info", "warning", "error", "loading"] as const;

const meta: Meta = { title: "Components/Feedback" };
export default meta;

export const Alerts: StoryObj = {
  render: () => (
    <div className="flex w-96 flex-col gap-3">
      <Alert>
        <CircleAlert />
        <AlertTitle>This computer runs an older Mino</AlertTitle>
        <AlertDescription>Update Mino there to undo file changes.</AlertDescription>
      </Alert>
      <Alert variant="destructive">
        <CircleAlert />
        <AlertTitle>The agent stopped</AlertTitle>
        <AlertDescription>The connection to the daemon was lost.</AlertDescription>
      </Alert>
    </div>
  ),
};

export const Toasts: StoryObj = {
  render: () => (
    <Toaster>
      <div className="flex gap-2">
        {TYPES.map((type) => (
          <Button
            key={type}
            variant="outline"
            onClick={() => toast.add({ type, title: "Worktree kept", description: "Your changes stay on disk." })}
          >
            {type}
          </Button>
        ))}
      </div>
    </Toaster>
  ),
};

export const EmptyState: StoryObj = {
  render: () => (
    <Empty className="w-96">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <Inbox />
        </EmptyMedia>
        <EmptyTitle>No sessions yet</EmptyTitle>
        <EmptyDescription>Start one to put an agent to work.</EmptyDescription>
      </EmptyHeader>
      <EmptyContent>
        <Button>New session</Button>
      </EmptyContent>
    </Empty>
  ),
};

export const Loading: StoryObj = {
  render: () => (
    <div className="flex w-72 items-center gap-3">
      <Spinner />
      <div className="flex flex-1 flex-col gap-2">
        <Skeleton className="h-3.5 w-full" />
        <Skeleton className="h-3.5 w-2/3" />
      </div>
    </div>
  ),
};
