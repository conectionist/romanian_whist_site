import { defineConfig, devices } from "@playwright/test";

// The same tests against the image, already running at SITE_URL. It serves no GitHub Pages build,
// so the tests of Pages' one 404 page are left out.
export default defineConfig({
  testDir: "tests/e2e",
  testIgnore: "**/pages-404.spec.ts",
  workers: 1,
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: process.env.SITE_URL ?? "http://127.0.0.1:8000",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } } }],
});
