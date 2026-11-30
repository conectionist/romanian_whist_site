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
