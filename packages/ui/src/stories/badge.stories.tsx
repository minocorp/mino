import type { Meta, StoryObj } from "@storybook/react-vite";

import { Badge } from "@mino/ui/components/badge";

const VARIANTS = ["default", "secondary", "outline", "destructive", "ghost"] as const;

const meta: Meta = { title: "Components/Badge" };
export default meta;

export const Variants: StoryObj = {
  render: () => (
    <div className="flex items-center gap-3">
      {VARIANTS.map((variant) => (
        <Badge key={variant} variant={variant}>
          {variant}
        </Badge>
      ))}
    </div>
  ),
};
