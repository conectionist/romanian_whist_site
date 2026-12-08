import { join } from "node:path";
import { test } from "@playwright/test";
import { en } from "../../src/i18n/en";
import { ro } from "../../src/i18n/ro";
import { keepLanguage, langs, pages } from "../e2e/support/site";
import { enlargePlayersText } from "../e2e/support/text-scale";
import { narrowPhones, openPage, outDir, sidewaysPhone, sizes, tablet } from "./support";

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

// Screenshots: the viewer open, which the mock-up has two pictures of: the window as it is, not the whole page.
for (const size of sizes) {
  test(`en-screenshot-viewer${size.suffix}`, async ({ browser }) => {
    const page = await openPage(browser, size, "en", "screenshots");
    await page.locator("a[data-tile]").first().click();
    await page.waitForFunction(() => {
      const image = document.querySelector<HTMLImageElement>("#screenshot-viewer img");
      return image !== null && !image.classList.contains("pending") && image.complete && image.naturalWidth > 0;
    });
    await page.screenshot({ path: join(outDir, `en-screenshot-viewer${size.suffix}.png`), animations: "disabled" });
    await page.context().close();
  });

  // What the mock-up has no picture of: the page when no script runs.
  test(`en-screenshots-nojs${size.suffix}`, async ({ browser }) => {
    const page = await openPage(browser, size, "en", "screenshots", { scripts: false });
    await page.screenshot({ path: join(outDir, `en-screenshots-nojs${size.suffix}.png`), fullPage: true, animations: "disabled" });
    await page.context().close();
  });
}

// The Terminal filter picked, the top of the page.
test("en-screenshots-terminal", async ({ browser }) => {
  const page = await openPage(browser, sizes[0], "en", "screenshots");
  await page.locator('button[data-filter="terminal"]').click();
  await page.screenshot({ path: join(outDir, "en-screenshots-terminal.png"), clip: { x: 0, y: 0, width: 1440, height: 1250 }, fullPage: true, animations: "disabled" });
  await page.context().close();
});

// A clip playing, and the same one paused by its button, and the Romanian page's desktop clip.
for (const [name, lang, pause] of [
  ["en-screenshots-clip-playing", "en", false],
  ["en-screenshots-clip-paused", "en", true],
  ["ro-screenshots-clip", "ro", false],
] as const) {
  test(name, async ({ browser }) => {
    const page = await openPage(browser, sizes[0], lang, "screenshots");
    const section = page.locator("main > section:nth-of-type(3)");
    await section.scrollIntoViewIfNeeded();
    const clips = page.locator("video[data-clip]");
    await clips.first().evaluate((video: HTMLVideoElement) => new Promise<void>((resolve) => (video.paused ? video.addEventListener("playing", () => resolve(), { once: true }) : resolve())));
    // A few seconds in, so that it is a frame of the game and not the poster.
    await page.waitForTimeout(3500);
    if (pause) {
      await page.locator("[data-clip-button]").first().click();
    }
    await section.screenshot({ path: join(outDir, `${name}.png`), animations: "disabled" });
    await page.context().close();
  });
}

// The viewer in a window as short as a phone held on its side, at the top and scrolled to the end: the mock-up has
// no picture of it.
for (const [name, scrolled] of [
  ["en-screenshot-viewer-short", false],
  ["en-screenshot-viewer-short-end", true],
] as const) {
  test(name, async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width: 568, height: 320 }, deviceScaleFactor: 2 });
    await keepLanguage(context);
    const page = await context.newPage();
    await page.goto("/en/screenshots/");
    await page.evaluate(() => document.fonts.ready);
    await page.locator("a[data-tile]").first().click();
    await page.waitForFunction(() => {
      const image = document.querySelector<HTMLImageElement>("#screenshot-viewer img");
      return image !== null && !image.classList.contains("pending") && image.complete && image.naturalWidth > 0;
    });
    if (scrolled) {
      await page.locator("#screenshot-viewer").evaluate((dialog) => {
        dialog.scrollTop = dialog.scrollHeight;
      });
    }
    await page.screenshot({ path: join(outDir, `${name}.png`), animations: "disabled" });
    await context.close();
  });
}

// About: what the mock-up has no picture of. The page between the phone and the wide layout, the Credits on their own,
// the players' table at three phone widths, with the focus on its box, and with the text enlarged and the box scrolled.
const dictionaries = { en, ro };

for (const lang of langs) {
  test(`${lang}-about-tablet`, async ({ browser }) => {
    const page = await openPage(browser, tablet, lang, "about");
    await page.screenshot({ path: join(outDir, `${lang}-about-tablet.png`), fullPage: true, animations: "disabled" });
    await page.context().close();
  });

  // The Credits at a phone's two widths, and with the phone on its side, where their label folds above the sentence.
  for (const size of [...sizes, sidewaysPhone]) {
    test(`${lang}-about-credits${size.suffix}`, async ({ browser }) => {
      const page = await openPage(browser, size, lang, "about");
      await page.locator("#credits").screenshot({ path: join(outDir, `${lang}-about-credits${size.suffix}.png`), animations: "disabled" });
      await page.context().close();
    });
  }

  for (const size of sizes) {
    test(`${lang}-about-table-focus${size.suffix}`, async ({ browser }) => {
      const page = await openPage(browser, size, lang, "about");
      await page.getByRole("link", { name: dictionaries[lang].about.rules.detail.link }).focus();
      await page.keyboard.press("Tab");
      const box = page.locator("[data-scroll-x]");
      await box.waitFor();
      const place = await box.evaluate((element) => {
        const rect = element.getBoundingClientRect();
        return { y: rect.top + scrollY, height: rect.height, focused: document.activeElement === element };
      });
      if (!place.focused) {
        throw new Error("the table's box did not take the focus");
      }
      await page.screenshot({
        path: join(outDir, `${lang}-about-table-focus${size.suffix}.png`),
        clip: { x: 0, y: Math.max(0, place.y - 24), width: size.viewport.width, height: place.height + 48 },
        fullPage: true,
        animations: "disabled",
      });
      await page.context().close();
    });
  }

  // The table fits at every phone width, where the mock-up's scrolls sideways.
  for (const size of [sizes[1], ...narrowPhones]) {
    test(`${lang}-about-table-${size.viewport.width}`, async ({ browser }) => {
      const page = await openPage(browser, size, lang, "about");
      const place = await page.locator("[data-scroll-x]").evaluate((element) => {
        const rect = element.getBoundingClientRect();
        return { y: rect.top + scrollY, height: rect.height };
      });
      await page.screenshot({
        path: join(outDir, `${lang}-about-table-${size.viewport.width}.png`),
        clip: { x: 0, y: place.y - 24, width: size.viewport.width, height: place.height + 48 },
        fullPage: true,
        animations: "disabled",
      });
      await page.context().close();
    });
  }

  // What the box is for: the text enlarged twice, which makes it scroll, with the box scrolled to its end.
  test(`${lang}-about-table-enlarged-end`, async ({ browser }) => {
    const page = await openPage(browser, sizes[1], lang, "about");
    await enlargePlayersText(page, 2);
    const box = page.locator("[data-scroll-x]");
    await box.evaluate((element) => {
      element.scrollLeft = element.scrollWidth;
    });
    await page.waitForFunction(() => {
      const element = document.querySelector("[data-scroll-x]") as HTMLElement;
      return element.scrollWidth > element.clientWidth && element.scrollLeft + element.clientWidth >= element.scrollWidth - 1;
    });
    const place = await box.evaluate((element) => {
      const rect = element.getBoundingClientRect();
      return { y: rect.top + scrollY, height: rect.height };
    });
    await page.screenshot({
      path: join(outDir, `${lang}-about-table-enlarged-end.png`),
      clip: { x: 0, y: place.y - 24, width: sizes[1].viewport.width, height: place.height + 48 },
      fullPage: true,
      animations: "disabled",
    });
    await page.context().close();
  });
}
