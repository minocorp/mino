import preview from "../../.storybook/preview";
import { Badge } from "./badge";
import { Button } from "./button";
import { Spinner } from "./spinner";

const meta = preview.meta({
  title: "Display/Spinner",
  component: Spinner,
});

export const Default = meta.story();

export const Sizes = meta.story({
  render: () => (
    <div className="flex items-center gap-4">
      <Spinner className="size-3" />
      <Spinner />
      <Spinner className="size-6" />
      <Spinner className="size-8" />
    </div>
  ),
});

export const Colors = meta.story({
  render: () => (
    <div className="flex items-center gap-4">
      <Spinner className="text-primary" />
      <Spinner className="text-muted-foreground" />
      <Spinner className="text-info" />
      <Spinner className="text-destructive" />
    </div>
  ),
});

export const InButton = meta.story({
  render: () => (
    <div className="flex items-center gap-3">
      <Button disabled>
        <Spinner data-icon="inline-start" />
        Syncing files
      </Button>
      <Badge variant="secondary">
        <Spinner />
        Saving changes
      </Badge>
    </div>
  ),
});
