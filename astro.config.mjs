import { readFileSync } from "node:fs";
import sitemap from "@astrojs/sitemap";
import { defineConfig } from "astro/config";
import languageScript from "./integrations/language-script.mjs";
import ogCard from "./integrations/og-card.mjs";

// The canonical and hreflang addresses and the sitemap are built from it, and the language
// script finds a page's twin through them.
const site = process.env.SITE_URL;
if (!site) {
  throw new Error("SITE_URL is not set. Run Astro through the npm scripts, or set it: SITE_URL=http://localhost:4321");
}

const { version } = JSON.parse(readFileSync(new URL("./package.json", import.meta.url), "utf8"));

export default defineConfig({
  site,
  base: process.env.BASE_PATH || "/",
  outDir: process.env.OUT_DIR || "dist",
  trailingSlash: "always",
  build: {
    format: "directory",
    // One 'self' policy covers the site only if no stylesheet is inlined.
    inlineStylesheets: "never",
  },
  i18n: {
    defaultLocale: "ro",
    locales: ["ro", "en"],
    routing: { prefixDefaultLocale: false },
  },
  integrations: [
    sitemap({ i18n: { defaultLocale: "ro", locales: { ro: "ro", en: "en" } } }),
    languageScript(),
    ogCard(),
  ],
  vite: {
    // No script is inlined and no url() becomes a data: address, either of which the policy would block.
    build: { assetsInlineLimit: 0 },
    define: {
      "import.meta.env.SITE_COMMIT": JSON.stringify(process.env.SITE_COMMIT || "unknown"),
      "import.meta.env.SITE_VERSION": JSON.stringify(version),
    },
  },
});
