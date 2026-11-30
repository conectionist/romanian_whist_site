import { defineConfig, devices } from "@playwright/test";
import { sitePort } from "./tests/e2e/support/servers";

// The pictures that are compared with the mock-up's, taken from the built site. Run by npm run shots.
export default defineConfig({
  testDir: "tests/look",
  workers: 1,
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  reporter: "list",
  timeout: 120_000,
  use: {
    baseURL: `http://127.0.0.1:${sitePort}`,
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    // --ignore-lock keeps the server in the foreground: run by a coding agent, Astro would otherwise start it in the background and exit.
    command: `node tools/astro.mjs preview --ignore-lock --host 127.0.0.1 --port ${sitePort}`,
    url: `http://127.0.0.1:${sitePort}/`,
    reuseExistingServer: false,
    timeout: 60_000,
  },
});
