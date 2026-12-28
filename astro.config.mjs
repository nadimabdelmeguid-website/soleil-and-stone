import { defineConfig } from "astro/config";
import sitemap from "@astrojs/sitemap";

export default defineConfig({
  site: "https://www.soleilandstone.com",

  integrations: [
    sitemap({
      filter: (url) => !/^\/admin(?:\/|$)/.test(new URL(url).pathname),
    })
  ]
});
