import preact from "@astrojs/preact";
import { defineConfig } from "astro/config";

export default defineConfig({
  site: "https://mino.minocorp.io",
  trailingSlash: "never",
  build: { format: "file" },
  integrations: [preact()],
  devToolbar: { enabled: false },
});
