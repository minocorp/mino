import { resolve } from "node:path";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  root: resolve(__dirname, "src/renderer"),
  resolve: { alias: { "@": resolve(__dirname, "src/renderer") } },
  plugins: [react(), tailwindcss()],
  worker: {
    format: "es",
  },
  server: {
    port: 5173,
    strictPort: true,
  },
});
