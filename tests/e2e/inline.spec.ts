import { inlineCode, tags } from "../../tools/check_links.mjs";
import { PHONE, WIDE } from "./support/mockup";
import { everyPage, expect, test } from "./support/site";

for (const { url } of everyPage) {
  test(`${url} is served with no inline code`, async ({ request }) => {
    const html = await (await request.get(url)).text();
    const pageTags = tags(html);
    expect(pageTags.length).toBeGreaterThan(50);
    expect(inlineCode(pageTags)).toEqual([]);
    expect(html).not.toMatch(/url\(\s*["']?data:/i);

    const sheets = pageTags.filter((tag) => tag.name === "link" && tag.attributes.get("rel") === "stylesheet").map((tag) => tag.attributes.get("href") ?? "");
    expect(sheets.length).toBeGreaterThan(0);
    for (const sheet of sheets) {
      const css = await (await request.get(sheet)).text();
      expect(css.length, sheet).toBeGreaterThan(100);
      expect(css, sheet).not.toMatch(/data:/i);
      expect(css, sheet).not.toMatch(/@import/i);
    }

    const scripts = pageTags.filter((tag) => tag.name === "script").map((tag) => ({ src: tag.attributes.get("src") ?? "", type: tag.attributes.get("type") }));
    const classic = scripts.filter((script) => script.type !== "module");
    expect(classic).toHaveLength(1);
    const code = await (await request.get(classic[0].src)).text();
    expect(code.startsWith("(function(){")).toBe(true);
    expect(code).not.toMatch(/(^|[;{}\s])(import|export)[\s{*("']/);
  });
}

for (const { url } of everyPage) {
  test(`${url} does not scroll sideways at 360 px`, async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    await page.goto(url);
    await page.evaluate(() => document.fonts.ready);
    const overflow = await page.evaluate(() => {
      const width = document.documentElement.clientWidth;
      // Only overflow-x: clip, which the card fan uses, is a cut the page accepts; the container itself is still checked.
      // A box that hides or scrolls its overflow, such as Panel, would hide content that is cut off by mistake.
      const clipped = (element: Element) => {
        for (let at = element.parentElement; at && at !== document.body; at = at.parentElement) {
          if (getComputedStyle(at).overflowX === "clip") {
            return true;
          }
        }
        return false;
      };
      const wide = [...document.querySelectorAll<HTMLElement>("body *")]
        .filter((element) => element.getClientRects().length > 0 && !element.closest(".skip-link, .visually-hidden, svg") && !clipped(element))
        .filter((element) => element.getBoundingClientRect().right > width + 0.5 || element.getBoundingClientRect().left < -0.5)
        .map((element) => `${element.tagName.toLowerCase()}.${element.className}`);
      return { scroll: document.documentElement.scrollWidth, width, wide };
    });
    expect(overflow.scroll).toBeLessThanOrEqual(overflow.width);
    expect(overflow.wide).toEqual([]);
  });
}

for (const [name, viewport] of [
  ["wide", WIDE],
  ["phone", PHONE],
] as const) {
  for (const url of ["/", "/en/", "/en/about/", "/en/404/", "/downloads/", "/en/downloads/", "/screenshots/", "/en/screenshots/"]) {
    test(`${url}: every target of the header and the footer is 44 px high, ${name}`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await page.goto(url);
      await page.evaluate(() => document.fonts.ready);
      const heights = async () =>
        page.evaluate(() =>
          [...document.querySelectorAll<HTMLElement>(".site-header a, .site-header button, .site-footer a, .skip-link, main a")]
            .filter((element) => element.getClientRects().length > 0)
            .map((element) => ({ what: `${element.tagName.toLowerCase()} "${(element.textContent ?? "").trim()}"`, height: element.getBoundingClientRect().height })),
        );
      const closed = await heights();
      expect(closed.length).toBeGreaterThan(12);
      expect(closed.filter((target) => target.height < 44)).toEqual([]);

      await page.locator(".lang-button:not([hidden])").click();
      expect((await heights()).filter((target) => target.height < 44)).toEqual([]);
      if (name === "phone") {
        await page.locator(".menu-button:not([hidden])").click();
        expect((await heights()).filter((target) => target.height < 44)).toEqual([]);
      }
    });
  }
}
