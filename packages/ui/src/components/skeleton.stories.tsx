import preview from "../../.storybook/preview";
import { Skeleton } from "./skeleton";

const meta = preview.meta({
  title: "Display/Skeleton",
  component: Skeleton,
});

export const Default = meta.story({
  render: (args) => <Skeleton {...args} className="h-4 w-64" />,
});

export const ListItem = meta.story({
  render: () => (
    <div className="flex items-center gap-4">
      <Skeleton className="size-10 rounded-full" />
      <div className="flex flex-col gap-2">
        <Skeleton className="h-4 w-56" />
        <Skeleton className="h-4 w-40" />
      </div>
    </div>
  ),
});

export const CardLoading = meta.story({
  render: () => (
    <div className="flex w-72 flex-col gap-3">
      <Skeleton className="h-32 w-full rounded-xl" />
      <Skeleton className="h-4 w-3/4" />
      <Skeleton className="h-4 w-1/2" />
    </div>
  ),
});

export const TaskList = meta.story({
  render: () => (
    <div className="flex w-80 flex-col gap-3">
      {[0, 1, 2, 3].map((row) => (
        <div key={row} className="flex items-center gap-3">
          <Skeleton className="size-4 rounded-sm" />
          <Skeleton className="h-4 flex-1" />
          <Skeleton className="h-5 w-12 rounded-full" />
        </div>
      ))}
    </div>
  ),
});
