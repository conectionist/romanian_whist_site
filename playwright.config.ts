import { defineConfig, devices } from "@playwright/test";
import { PAGES_BASE, pagesOrigin, sitePort, pagesPort } from "./tests/e2e/support/servers";

// The built site, served by astro preview, and the build for GitHub Pages on a server that answers
// as Pages does. Another port: SITE_PORT and PAGES_PORT.
export default defineConfig({
  testDir: "tests/e2e",
  workers: 1,
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: `http://127.0.0.1:${sitePort}`,
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } } }],
  webServer: [
    {
      // --ignore-lock keeps the server in the foreground: run by a coding agent, Astro would otherwise start it in the background and exit.
      command: `node tools/astro.mjs preview --ignore-lock --host 127.0.0.1 --port ${sitePort}`,
      url: `http://127.0.0.1:${sitePort}/`,
      reuseExistingServer: false,
      timeout: 60_000,
    },
    {
      command: `node tests/e2e/support/pages-server.mjs --port ${pagesPort}`,
      url: `${pagesOrigin}${PAGES_BASE}`,
      reuseExistingServer: false,
      timeout: 30_000,
    },
  ],
});
