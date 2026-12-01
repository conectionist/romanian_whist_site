import { join } from "node:path";
import { test } from "@playwright/test";
import { langs, pages } from "../e2e/support/site";
import { openPage, outDir, sizes } from "./support";

// Each picture has the name of the mock-up's picture of the same thing, which pair_shots.py pairs it with.

for (const size of sizes) {
  for (const lang of langs) {
    for (const { id } of pages) {
      test(`${lang}-${id}${size.suffix}`, async ({ browser }) => {
        const page = await openPage(browser, size, lang, id);
        await page.screenshot({ path: join(outDir, `${lang}-${id}${size.suffix}.png`), fullPage: true, animations: "disabled" });
        await page.context().close();
      });
    }

    test(`${lang}-404${size.suffix}`, async ({ browser }) => {
      const page = await openPage(browser, size, lang, "notFound");
      await page.screenshot({ path: join(outDir, `${lang}-404${size.suffix}.png`), fullPage: true, animations: "disabled" });
      await page.context().close();
    });
  }
}

test("en-language-menu", async ({ browser }) => {
  const page = await openPage(browser, sizes[0], "en", "home");
  await page.locator(".lang-button:not([hidden])").click();
  await page.screenshot({ path: join(outDir, "en-language-menu.png"), clip: { x: 0, y: 0, width: 1440, height: 260 }, animations: "disabled" });
  await page.context().close();
});

test("en-menu-phone", async ({ browser }) => {
  const page = await openPage(browser, sizes[1], "en", "home");
  await page.locator(".menu-button:not([hidden])").click();
  await page.screenshot({ path: join(outDir, "en-menu-phone.png"), clip: { x: 0, y: 0, width: 390, height: 700 }, animations: "disabled" });
  await page.context().close();
});

// The two moments of Downloads the mock-up has: the first 1250 px with Linux or macOS picked on both cards.
for (const [name, system] of [
  ["en-downloads-linux", "Linux"],
  ["en-downloads-macos", "macOS"],
] as const) {
  test(name, async ({ browser }) => {
    const page = await openPage(browser, sizes[0], "en", "downloads");
    for (const client of ["desktop", "terminal"]) {
      await page.locator(`li[data-client="${client}"]`).getByRole("button", { name: system, exact: true }).click();
    }
    await page.screenshot({ path: join(outDir, `${name}.png`), clip: { x: 0, y: 0, width: 1440, height: 1250 }, fullPage: true, animations: "disabled" });
    await page.context().close();
  });
}

// What the mock-up has no picture of: the list of Linux files open over the desktop card, and the page when no script runs.
for (const size of sizes) {
  test(`en-downloads-linux-menu${size.suffix}`, async ({ browser }) => {
    const page = await openPage(browser, size, "en", "downloads");
    const desktop = page.locator('li[data-client="desktop"]');
    await desktop.getByRole("button", { name: "Linux", exact: true }).click();
    await desktop.locator(".arrow:visible").click();
    const box = (await desktop.boundingBox())!;
    await page.screenshot({
      path: join(outDir, `en-downloads-linux-menu${size.suffix}.png`),
      clip: { x: 0, y: Math.max(0, box.y - 20), width: size.viewport.width, height: box.height + 120 },
      fullPage: true,
      animations: "disabled",
    });
    await page.context().close();
  });

  test(`en-downloads-nojs${size.suffix}`, async ({ browser }) => {
    const page = await openPage(browser, size, "en", "downloads", { scripts: false });
    await page.screenshot({ path: join(outDir, `en-downloads-nojs${size.suffix}.png`), fullPage: true, animations: "disabled" });
    await page.context().close();
  });
}
