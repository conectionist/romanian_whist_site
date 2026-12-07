import { inlineCode, tags } from "../../tools/check_links.mjs";
import { PHONE, WIDE } from "./support/mockup";
import { everyPage, expect, test } from "./support/site";

for (const { id, url } of everyPage) {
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
    // The language script has a src and is no module. The structured data is a script that is data, once on each Home and nowhere else.
    expect(scripts.filter((script) => script.type === "application/ld+json")).toHaveLength(id === "home" ? 1 : 0);
    const classic = scripts.filter((script) => script.src !== "" && script.type !== "module");
    expect(classic).toHaveLength(1);
    const code = await (await request.get(classic[0].src)).text();
    expect(code.startsWith("(function(){")).toBe(true);
    expect(code).not.toMatch(/(^|[;{}\s])(import|export)[\s{*("']/);
  });
}

// The widths of the phase's last look: two phones, a tablet in each position, and a laptop and a monitor.
const widths = [
  { width: 360, height: 740 },
  { width: 390, height: 844 },
  { width: 768, height: 1024 },
  { width: 1024, height: 768 },
  { width: 1440, height: 900 },
  { width: 1920, height: 1080 },
] as const;

for (const { width, height, url } of widths.flatMap((size) => everyPage.map((entry) => ({ ...size, ...entry })))) {
  test(`${url} does not scroll sideways at ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto(url);
    await page.evaluate(() => document.fonts.ready);
    const overflow = await page.evaluate(() => {
      const clientWidth = document.documentElement.clientWidth;
      // Only overflow-x: clip, which the card fan uses, is a cut the page accepts; the container itself is still checked.
      // A box that hides or scrolls its overflow, such as Panel, would hide content that is cut off by mistake.
      // The one other thing the page accepts is a box a visitor can scroll: marked, scrolling sideways, and reachable with the keyboard.
      const clipped = (element: Element) => {
        for (let at = element.parentElement; at && at !== document.body; at = at.parentElement) {
          if (getComputedStyle(at).overflowX === "clip") {
            return true;
          }
          if (at.hasAttribute("data-scroll-x") && getComputedStyle(at).overflowX === "auto" && (at as HTMLElement).tabIndex >= 0) {
            return true;
          }
        }
        return false;
      };
      const wide = [...document.querySelectorAll<HTMLElement>("body *")]
        .filter((element) => element.getClientRects().length > 0 && !element.closest(".skip-link, .visually-hidden, svg") && !clipped(element))
        .filter((element) => element.getBoundingClientRect().right > clientWidth + 0.5 || element.getBoundingClientRect().left < -0.5)
        .map((element) => `${element.tagName.toLowerCase()}.${element.className}`);
      return { scroll: document.documentElement.scrollWidth, width: clientWidth, wide };
    });
    expect(overflow.scroll).toBeLessThanOrEqual(overflow.width);
    expect(overflow.wide).toEqual([]);
  });
}

// The only box that scrolls sideways is About's table of computer players, and a keyboard reaches it.
for (const { id, url } of everyPage) {
  test(`${url} has ${id === "about" ? "exactly one box" : "no box"} that scrolls sideways`, async ({ page }) => {
    await page.goto(url);
    const boxes = await page.locator("[data-scroll-x]").evaluateAll((all) =>
      all.map((element) => ({ overflowX: getComputedStyle(element).overflowX, tabIndex: (element as HTMLElement).tabIndex, role: element.getAttribute("role") })),
    );
    expect(boxes).toEqual(id === "about" ? [{ overflowX: "auto", tabIndex: 0, role: "region" }] : []);
  });
}

for (const [name, viewport] of [
  ["wide", WIDE],
  ["phone", PHONE],
] as const) {
  for (const url of ["/", "/en/", "/about/", "/en/about/", "/en/404/", "/downloads/", "/en/downloads/", "/screenshots/", "/en/screenshots/"]) {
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
