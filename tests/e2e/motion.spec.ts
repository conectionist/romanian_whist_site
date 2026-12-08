import type { Page } from "@playwright/test";
import { everyPage, expect, test } from "./support/site";

/** Every element of the page, and its ::before and ::after, that has a transition that lasts or an animation: where there is motion. */
function movers(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const found: string[] = [];
    for (const element of [document.documentElement, ...document.querySelectorAll("*")]) {
      for (const pseudo of [null, "::before", "::after"]) {
        const style = getComputedStyle(element, pseudo);
        // A <source> has no style at all, so nothing to move.
        if (style.animationName === "") {
          continue;
        }
        const lasts = style.transitionDuration.split(",").some((duration) => parseFloat(duration) > 0);
        if (lasts || style.animationName !== "none") {
          found.push(`${element.tagName.toLowerCase()}${element.className && typeof element.className === "string" ? `.${element.className.trim().split(/\s+/)[0]}` : ""}${pseudo ?? ""}: transition ${style.transitionDuration}, animation ${style.animationName}`);
        }
      }
    }
    return found;
  });
}

const tileTransform = (page: Page) => page.locator("a[data-tile]").first().evaluate((tile) => getComputedStyle(tile).transform);

test.describe("when the visitor asks for less motion", () => {
  test.use({ reducedMotion: "reduce" });

  for (const { url } of everyPage) {
    test(`${url} has no transition and no animation`, async ({ page }) => {
      await page.goto(url);
      await page.evaluate(() => document.fonts.ready);
      // The request reaches the page, so that a page that has none to find has not simply been shown the default.
      expect(await page.evaluate(() => matchMedia("(prefers-reduced-motion: reduce)").matches)).toBe(true);
      expect(await movers(page)).toEqual([]);
    });
  }

  for (const url of ["/screenshots/", "/en/screenshots/"]) {
    test(`${url}: a screenshot's tile does not lift when the pointer is on it`, async ({ page }) => {
      await page.goto(url);
      const tile = page.locator("a[data-tile]").first();
      await tile.hover();
      await expect(tile).toHaveCSS("transition-duration", "0s");
      // A lift that was only slow would show by now: the page's own is 0.18 s.
      await page.waitForTimeout(400);
      expect(await tileTransform(page)).toBe("none");
    });
  }
});

// Without the request the same page moves, so the checks above are not passing for want of anything to find.
test.describe("when the visitor asks for nothing", () => {
  test.use({ reducedMotion: "no-preference" });

  for (const url of ["/screenshots/", "/en/screenshots/"]) {
    test(`${url}: a screenshot's tile has its transition and lifts when the pointer is on it`, async ({ page }) => {
      await page.goto(url);
      expect(await page.evaluate(() => matchMedia("(prefers-reduced-motion: reduce)").matches)).toBe(false);
      expect((await movers(page)).some((mover) => mover.startsWith("a.tile"))).toBe(true);
      const tile = page.locator("a[data-tile]").first();
      expect(await tileTransform(page)).toBe("none");
      await tile.hover();
      await expect(tile).toHaveCSS("transition-duration", "0.18s, 0.18s");
      await expect.poll(() => tileTransform(page)).toBe("matrix(1, 0, 0, 1, 0, -4)");
    });
  }
});
