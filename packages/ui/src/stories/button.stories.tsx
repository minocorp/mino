import type { Meta, StoryObj } from "@storybook/react-vite";
import { ArrowUp, Plus } from "lucide-react";

import { Button } from "@mino/ui/components/button";
import { Spinner } from "@mino/ui/components/spinner";

const VARIANTS = ["default", "secondary", "outline", "ghost", "destructive", "link"] as const;
const SIZES = ["lg", "default", "sm", "xs"] as const;
const ICON_SIZES = ["icon-lg", "icon", "icon-sm", "icon-xs"] as const;

const meta = {
  title: "Components/Button",
  component: Button,
  args: { children: "Start session" },
  argTypes: {
    variant: { control: "select", options: VARIANTS },
    size: { control: "select", options: [...SIZES, ...ICON_SIZES] },
  },
} satisfies Meta<typeof Button>;
export default meta;

type Story = StoryObj<typeof meta>;

export const Playground: Story = {};

export const Variants: Story = {
  render: () => (
    <div className="flex items-center gap-3">
      {VARIANTS.map((variant) => (
        <Button key={variant} variant={variant}>
          {variant}
        </Button>
      ))}
    </div>
  ),
};

export const Sizes: Story = {
  render: () => (
    <div className="flex items-center gap-3">
      {SIZES.map((size) => (
        <Button key={size} size={size}>
          {size}
        </Button>
      ))}
      {ICON_SIZES.map((size) => (
        <Button key={size} size={size} variant="outline" aria-label={size}>
          <Plus />
        </Button>
      ))}
    </div>
  ),
};

export const States: Story = {
  render: () => (
    <div className="flex items-center gap-3">
      <Button>
        <ArrowUp data-icon="inline-start" />
        With icon
      </Button>
      <Button disabled>
        <Spinner data-icon="inline-start" />
        Starting
      </Button>
      <Button disabled>Disabled</Button>
    </div>
  ),
};
