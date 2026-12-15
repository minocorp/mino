import { dirname } from "node:path";
import { fileURLToPath } from "node:url";

import { defineMain } from "@storybook/react-vite/node";
import tailwindcss from "@tailwindcss/vite";

function packagePath(name: string) {
  return dirname(fileURLToPath(import.meta.resolve(`${name}/package.json`)));
}

export default defineMain({
  stories: ["../src/**/*.mdx", "../src/**/*.stories.tsx"],
  addons: [
    packagePath("@storybook/addon-docs"),
    packagePath("@storybook/addon-a11y"),
    packagePath("@storybook/addon-themes"),
    packagePath("@storybook/addon-vitest"),
  ],
  framework: packagePath("@storybook/react-vite"),
  core: { disableTelemetry: true },
  async viteFinal(config) {
    config.plugins = [...(config.plugins ?? []), tailwindcss()];
    return config;
  },
});
