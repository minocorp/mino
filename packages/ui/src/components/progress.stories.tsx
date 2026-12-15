import preview from "../../.storybook/preview";
import { Progress, ProgressLabel, ProgressValue } from "./progress";

const meta = preview.meta({
  title: "Display/Progress",
  component: Progress,
  args: { value: 60 },
  argTypes: { value: { control: { type: "range", min: 0, max: 100 } } },
  decorators: [
    (Story) => (
      <div className="w-80">
        <Story />
      </div>
    ),
  ],
});

export const Default = meta.story({
  render: (args) => (
    <Progress {...args}>
      <ProgressLabel>Weekly goal</ProgressLabel>
      <ProgressValue />
    </Progress>
  ),
});

export const Values = meta.story({
  render: () => (
    <div className="flex flex-col gap-5">
      <Progress value={0}>
        <ProgressLabel>Not started</ProgressLabel>
        <ProgressValue />
      </Progress>
      <Progress value={35}>
        <ProgressLabel>Packing list</ProgressLabel>
        <ProgressValue />
      </Progress>
      <Progress value={80}>
        <ProgressLabel>Quarterly review</ProgressLabel>
        <ProgressValue />
      </Progress>
      <Progress value={100}>
        <ProgressLabel>Upload progress</ProgressLabel>
        <ProgressValue />
      </Progress>
    </div>
  ),
});

export const Indeterminate = meta.story({
  render: () => (
    <Progress value={null}>
      <ProgressLabel>Syncing files</ProgressLabel>
    </Progress>
  ),
});

export const CustomValueText = meta.story({
  render: () => (
    <Progress value={3} max={5}>
      <ProgressLabel>Items completed today</ProgressLabel>
      <ProgressValue>{(_formatted, value) => `${value} of 5`}</ProgressValue>
    </Progress>
  ),
});
