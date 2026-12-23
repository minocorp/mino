import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./e2e",
  timeout: 30_000,
  retries: 0,
  fullyParallel: true,
  workers: 4,
  use: {
    actionTimeout: 5_000,
    trace: "retain-on-failure",
  },
});
