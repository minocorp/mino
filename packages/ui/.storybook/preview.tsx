import { withThemeByDataAttribute } from "@storybook/addon-themes";
import type { Preview } from "@storybook/react-vite";

import { TooltipProvider } from "@mino/ui/components/tooltip";
import "./preview.css";

const preview: Preview = {
  parameters: {
    layout: "centered",
    backgrounds: { disable: true },
    options: { storySort: { order: ["Foundations", "Components"] } },
  },
  decorators: [
    withThemeByDataAttribute({
      attributeName: "data-theme",
      defaultTheme: "dark",
      themes: { light: "light", dark: "dark", "light, high contrast": "light-hc", "dark, high contrast": "dark-hc" },
    }),
    (Story) => (
      <TooltipProvider>
        <Story />
      </TooltipProvider>
    ),
  ],
};

export default preview;
