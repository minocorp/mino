import preview from "../../.storybook/preview";
import { AspectRatio } from "./aspect-ratio";

const meta = preview.meta({
  title: "Display/AspectRatio",
  component: AspectRatio,
  args: { ratio: 16 / 9 },
  argTypes: { ratio: { control: { type: "number", step: 0.1 } } },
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
    <AspectRatio
      {...args}
      className="flex items-center justify-center rounded-lg bg-muted text-sm text-muted-foreground"
    >
      16:9 meeting preview
    </AspectRatio>
  ),
});

export const Ratios = meta.story({
  render: () => (
    <div className="flex w-[34rem] items-start gap-4">
      <div className="flex-1">
        <AspectRatio
          ratio={1}
          className="flex items-center justify-center rounded-lg bg-muted text-sm text-muted-foreground"
        >
          1:1
        </AspectRatio>
      </div>
      <div className="flex-1">
        <AspectRatio
          ratio={4 / 3}
          className="flex items-center justify-center rounded-lg bg-muted text-sm text-muted-foreground"
        >
          4:3
        </AspectRatio>
      </div>
      <div className="flex-1">
        <AspectRatio
          ratio={16 / 9}
          className="flex items-center justify-center rounded-lg bg-muted text-sm text-muted-foreground"
        >
          16:9
        </AspectRatio>
      </div>
    </div>
  ),
});
