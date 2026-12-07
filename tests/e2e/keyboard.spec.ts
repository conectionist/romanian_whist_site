import type { Page } from "@playwright/test";
import { collectStops, placeInStops, pressTo } from "./support/keyboard";
import { PHONE, WIDE } from "./support/mockup";
import { everyPage, expect, keepLanguage, test } from "./support/site";

const viewports = [
  { name: "wide", viewport: WIDE },
  { name: "phone", viewport: PHONE },
] as const;

/** Which of the stops are a video with controls, which holds the focus through its own buttons. */
const videosOf = (page: Page) => page.evaluate(() => window.__stops.map((stop) => stop instanceof HTMLVideoElement));

/**
 * Walks a page from its top with Tab and back with Shift+Tab, expecting the keyboard to reach each stop once, in the page's
 * order, and show it. At the end one more Tab leaves the stops: the focus is on the page itself, or has gone round to the first.
 */
async function walk(page: Page): Promise<{ names: string[] }> {
  const names = await collectStops(page);
  const videos = await videosOf(page);
  // The skip link is the first thing the keyboard reaches, on every page.
  expect(names[0]).toContain("skip-link");
  expect(names.length, "the stops of the page").toBeGreaterThanOrEqual(8);
  // A second opinion on what a stop is: every link that is shown is one.
  expect(await page.getByRole("link").count()).toBe(await page.evaluate(() => window.__stops.filter((stop) => stop.matches("a[href]")).length));

  expect(await placeInStops(page), "nothing has the focus before the first Tab").toBe(-1);
  for (let to = 0; to < names.length; to += 1) {
    await pressTo(page, "Tab", to, names, to > 0 && videos[to - 1] ? to - 1 : null);
  }
  await page.keyboard.press("Tab");
  const after = await placeInStops(page);
  test.info().annotations.push({ type: "after the last stop", description: after === -1 ? "the page itself" : "the first stop" });
  expect([-1, 0], "one more Tab leaves the page's stops, to the page itself or round to the first").toContain(after);
  if (videos.at(-1)) {
    // The last stop's own buttons are what keeps the focus there, so the press above may still be inside it.
    throw new Error("The walk does not know how to leave a video that is the last stop.");
  }

  // Back from the last stop to the first.
  await page.evaluate(() => window.__stops.at(-1)?.focus());
  for (let to = names.length - 2; to >= 0; to -= 1) {
    await pressTo(page, "Shift+Tab", to, names, videos[to + 1] ? to + 1 : null);
  }
  return { names };
}

for (const { name, viewport } of viewports) {
  for (const { url } of everyPage) {
    test(`${url} is walked by the keyboard, ${name}: every stop once in order, with the ring, in view and uncovered`, async ({ page }, testInfo) => {
      test.setTimeout(120_000);
      await page.setViewportSize(viewport);
      await page.goto(url);
      await page.evaluate(() => document.fonts.ready);
      const { names } = await walk(page);
      testInfo.annotations.push({ type: "stops", description: String(names.length) });
    });

    test(`${url}: Enter on the skip link, then Tab, lands on the first stop inside the page's main, ${name}`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await page.goto(url);
      await page.evaluate(() => document.fonts.ready);
      const names = await collectStops(page);
      await page.keyboard.press("Tab");
      await expect(page.locator(".skip-link")).toBeFocused();
      await page.keyboard.press("Enter");
      await expect(page).toHaveURL(/#main$/);
      await page.keyboard.press("Tab");
      const first = await page.evaluate(() => {
        const main = document.querySelector("main")!;
        const stop = window.__stops.find((candidate) => main.contains(candidate));
        return { at: stop ? window.__stops.indexOf(stop) : -1, active: document.activeElement ? window.__stops.indexOf(document.activeElement as HTMLElement) : -1 };
      });
      expect(first.at, "the page has a stop inside main").toBeGreaterThan(0);
      expect(first.active, `the focus is on ${names[first.active] ?? "something that is no stop"}, not on ${names[first.at]}`).toBe(first.at);
    });
  }
}

// Firefox keeps a video focusable when its controls are taken away, which would be a stop that does nothing, before the button.
for (const url of ["/screenshots/", "/en/screenshots/"]) {
  test(`${url}: a clip that the script gives a button to is not a stop of its own`, async ({ page }) => {
    await page.goto(url);
    const clips = page.locator("video[data-clip]");
    await expect(clips).toHaveCount(2);
    for (let index = 0; index < 2; index += 1) {
      await expect(clips.nth(index)).not.toHaveAttribute("controls", /.*/);
      await expect(clips.nth(index)).toHaveAttribute("tabindex", "-1");
      await expect(page.locator("[data-clip-button]").nth(index)).toBeVisible();
    }
  });
}

// Without its scripts a page has other stops: the language menu is a <details>, Downloads lists every file and the
// clips have the browser's own controls.
test.describe("with no script", () => {
  for (const { url } of everyPage.filter((candidate) => candidate.lang === "en")) {
    test(`${url} is walked by the keyboard with its scripts refused, wide`, async ({ browser }, testInfo) => {
      test.setTimeout(180_000);
      const context = await browser.newContext({ viewport: WIDE });
      await keepLanguage(context);
      await context.route(/\.js(\?.*)?$/, (route) => route.abort());
      const page = await context.newPage();
      await page.goto(url);
      await page.evaluate(() => document.fonts.ready);
      const { names } = await walk(page);
      testInfo.annotations.push({ type: "stops", description: String(names.length) });
      await context.close();
    });
  }
});
