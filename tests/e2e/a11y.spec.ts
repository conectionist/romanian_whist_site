import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Browser, type Page } from "@playwright/test";
import { groundOf, luminance, measure, textFacts, type ContrastResult } from "./support/contrast";
import { PHONE, WIDE, mockupHeights, setPageHeight } from "./support/mockup";
import { stubPlatform } from "./support/platform";
import { enlargePlayersText } from "./support/text-scale";
import { everyPage, keepLanguage } from "./support/site";

type AxeResults = Awaited<ReturnType<AxeBuilder["analyze"]>>;

const sizes = [
  { name: "wide", viewport: WIDE },
  { name: "phone", viewport: PHONE },
  // Below about 1100 px Home's hero is one column, with its text next to the glow's centre, so the widths between the two need a check of their own.
  { name: "tablet", viewport: { width: 768, height: 1024 } },
] as const;

// The pixel check adds a style of its own, which the content-security-policy of the image would refuse.
async function open(browser: Browser, viewport: { width: number; height: number }, url: string, { scripts = true } = {}): Promise<Page> {
  const context = await browser.newContext({ bypassCSP: true, viewport });
  await keepLanguage(context);
  // axe needs scripts to run in the page, so the page's own are refused instead, as a script blocker does.
  if (!scripts) {
    await context.route(/\.js(\?.*)?$/, (route) => route.abort());
  }
  // The downloads start on Windows, as the mock-up's do, whatever system the tests run on.
  await stubPlatform(context, "windows");
  const page = await context.newPage();
  await page.goto(url);
  await page.evaluate(() => document.fonts.ready);
  return page;
}

const summary = (result: ContrastResult) =>
  `${result.selector} "${result.text}": ${result.color} on ${result.against} is ${result.ratio.toFixed(2)}:1, under ${result.needed}:1`;

/**
 * axe lists text over a picture, as the felt is, as incomplete: each is measured here against the
 * pixels behind it, and anything else left incomplete fails. The gold titles are measured whether
 * axe lists them or not, since their letters have no colour for axe to read.
 */
async function expectAccessible(page: Page, results: AxeResults, within = "body"): Promise<ContrastResult[]> {
  expect(results.violations.map((violation) => `${violation.id}: ${violation.nodes.map((node) => node.target.join(" ")).join(", ")}`)).toEqual([]);

  // axe asks for captions on every video with no <track>. The clips have no sound track, which
  // screenshots.spec.ts proves, so that one result is let through for a clip and for nothing else.
  const unsettled = results.incomplete.filter((result) => result.id !== "color-contrast" && result.id !== "video-caption");
  expect(unsettled.map((result) => `${result.id}: ${result.nodes.map((node) => node.target.join(" ")).join(", ")}`)).toEqual([]);
  for (const result of results.incomplete.filter((candidate) => candidate.id === "video-caption")) {
    for (const node of result.nodes) {
      const isClip = await page.evaluate((selector) => document.querySelector(selector)?.matches("video[data-clip]") === true, String(node.target[0]));
      expect(isClip, `${node.target.join(" ")} is not a clip`).toBe(true);
    }
  }

  const gold = await page.locator(within).evaluate((scope) => {
    const clipped = [...scope.querySelectorAll<HTMLElement>("*")].filter((element) => getComputedStyle(element).backgroundClip === "text");
    clipped.forEach((element, index) => element.setAttribute("data-gold-check", String(index)));
    return clipped.map((element, index) => `${element.tagName.toLowerCase()}[data-gold-check="${index}"]`);
  });
  const selectors = [...results.incomplete.filter((result) => result.id === "color-contrast").flatMap((result) => result.nodes.map((node) => String(node.target[0]))), ...gold];
  if (selectors.length === 0) {
    return [];
  }
  const facts = [];
  for (const selector of selectors) {
    facts.push(await textFacts(page, selector));
  }
  const ground = await groundOf(page);
  // A text that a scrolling box has cut off entirely is not drawn, and there is nothing to read.
  const measured = facts.filter((fact) => !fact.cutOff).flatMap((fact) => measure(fact, ground));
  expect(measured.filter((result) => !result.passes).map(summary)).toEqual([]);
  return measured;
}

// The plain pages are looked at at three more widths, with the page as tall as its own text makes it, since the mock-up has no picture of them.
const moreWidths = [
  { name: "360 px", viewport: { width: 360, height: 740 } },
  { name: "1024 px", viewport: { width: 1024, height: 768 } },
  { name: "1920 px", viewport: { width: 1920, height: 1080 } },
] as const;

for (const { name, viewport } of [...sizes, ...moreWidths]) {
  for (const { lang, id, url } of everyPage) {
    test(`${url} is accessible, ${name}`, async ({ browser }, testInfo) => {
      const page = await open(browser, viewport, url);
      if (id !== "notFound" && (name === "wide" || name === "phone")) {
        await setPageHeight(page, mockupHeights[lang][id][name]);
      }
      const results = await new AxeBuilder({ page }).analyze();
      // Every text of these pages is over the felt, so a run that measures none has gone wrong.
      expect(results.incomplete.some((result) => result.id === "color-contrast")).toBe(true);
      const measured = await expectAccessible(page, results);
      const title = measured.filter((result) => result.kind === "gold" && result.selector.startsWith("h1["));
      expect(title.length, "each colour of the title's gradient is measured").toBeGreaterThanOrEqual(3);
      const [lowest] = [...measured].sort((a, b) => a.ratio / a.needed - b.ratio / b.needed);
      testInfo.annotations.push({ type: "lowest contrast", description: lowest ? `${lowest.ratio.toFixed(2)}:1, needs ${lowest.needed}:1, ${lowest.selector} "${lowest.text}"` : "none measured" });
      await page.context().close();
    });
  }
}

// Downloads in the states a click or a missing script leave it in, at its own height: macOS picked
// on both cards, with its warnings, Linux's list open over the card's foot, and every file listed.
const downloads = [
  { lang: "en", url: "/en/downloads/", mac: "macOS", linux: "Linux" },
  { lang: "ro", url: "/downloads/", mac: "macOS", linux: "Linux" },
] as const;

for (const { name, viewport } of sizes) {
  for (const { url, mac, linux } of downloads) {
    test(`${url} with macOS picked on both cards is accessible, ${name}`, async ({ browser }) => {
      const page = await open(browser, viewport, url);
      for (const client of ["desktop", "terminal"]) {
        await page.locator(`li[data-client="${client}"]`).getByRole("button", { name: mac, exact: true }).click();
      }
      await expect(page.getByRole("note")).toHaveCount(2);
      const results = await new AxeBuilder({ page }).analyze();
      expect(results.incomplete.some((result) => result.id === "color-contrast")).toBe(true);
      await expectAccessible(page, results);
      await page.context().close();
    });

    // The open list covers the facts under it, so only the button and the list are checked, as an open menu is checked in its header.
    test(`${url} with the list of Linux files open is accessible, ${name}`, async ({ browser }) => {
      const page = await open(browser, viewport, url);
      const desktop = page.locator('li[data-client="desktop"]');
      await desktop.getByRole("button", { name: linux, exact: true }).click();
      await desktop.locator(".arrow:visible").click();
      await expect(desktop.locator("[data-split-list]:visible")).toHaveCount(1);
      const split = 'li[data-client="desktop"] .download[data-panel="linux"] .split';
      const results = await new AxeBuilder({ page }).include(split).analyze();
      expect(results.incomplete.some((result) => result.id === "color-contrast")).toBe(true);
      await expectAccessible(page, results, split);
      await page.context().close();
    });

    test(`${url} with JavaScript off is accessible, ${name}`, async ({ browser }) => {
      const page = await open(browser, viewport, url, { scripts: false });
      await expect(page.locator(".download:visible")).toHaveCount(7);
      const results = await new AxeBuilder({ page }).analyze();
      expect(results.incomplete.some((result) => result.id === "color-contrast")).toBe(true);
      await expectAccessible(page, results);
      await page.context().close();
    });
  }
}

// Screenshots with each filter picked, with the viewer open and with its scripts blocked, all at the
// finished page's height, since the felt behind the top of a shorter page is darker.
const screenshotPages = [
  { lang: "en", url: "/en/screenshots/" },
  { lang: "ro", url: "/screenshots/" },
] as const;
const filtersOf = ["all", "desktop", "terminal", "browser"] as const;

for (const { name, viewport } of sizes) {
  for (const { lang, url } of screenshotPages) {
    const heightOf = (page: Page) => (name === "tablet" ? Promise.resolve() : setPageHeight(page, mockupHeights[lang].screenshots[name]));

    for (const filter of filtersOf) {
      test(`${url} with the ${filter} filter picked is accessible, ${name}`, async ({ browser }) => {
        const page = await open(browser, viewport, url);
        await page.locator(`button[data-filter="${filter}"]`).click();
        await expect(page.locator(`button[data-filter="${filter}"]`)).toHaveAttribute("aria-pressed", "true");
        await heightOf(page);
        const results = await new AxeBuilder({ page }).analyze();
        expect(results.incomplete.some((result) => result.id === "color-contrast")).toBe(true);
        await expectAccessible(page, results);
        await page.context().close();
      });
    }

    // axe knows nothing of the top layer, so it is pointed at the open viewer; the dark ground it is read on is the dialog's own.
    test(`${url} with the viewer open is accessible, ${name}`, async ({ browser }) => {
      const page = await open(browser, viewport, url);
      await heightOf(page);
      await page.locator("a[data-tile]").first().click();
      await expect(page.locator("#screenshot-viewer")).toHaveJSProperty("open", true);
      expect(await page.evaluate(() => scrollY)).toBe(0);
      const results = await new AxeBuilder({ page }).include("#screenshot-viewer").analyze();
      await expectAccessible(page, results, "#screenshot-viewer");

      // The viewer's three lines, whatever axe made of them, against the pixels behind them, which are dark.
      const ground = await groundOf(page);
      for (const selector of ["[data-viewer-client]", "[data-viewer-caption]", "[data-viewer-position]"]) {
        const facts = await textFacts(page, `#screenshot-viewer ${selector}`);
        const [result] = measure(facts, ground);
        expect(result.passes, summary(result)).toBe(true);
        expect(luminance(ground.summary(facts.box).lightest), `the ground behind ${selector} is dark`).toBeLessThan(0.05);
      }
      await page.context().close();
    });

    test(`${url} with JavaScript off is accessible, ${name}`, async ({ browser }) => {
      const page = await open(browser, viewport, url, { scripts: false });
      await expect(page.locator("li[data-client]:visible")).toHaveCount(18);
      await expect(page.locator(".filters")).toBeHidden();
      await heightOf(page);
      const results = await new AxeBuilder({ page }).analyze();
      expect(results.incomplete.some((result) => result.id === "color-contrast")).toBe(true);
      await expectAccessible(page, results);
      await page.context().close();
    });
  }
}

// Nothing of the table of computer players is cut off on a phone, as it fits. A visitor who enlarges the text makes its box scroll,
// and what the box hides is measured where it is shown: with the text at three times its size, the browser's largest, and the
// box scrolled to its end. The test says first that something is cut off, so that it can't pass for nothing.
for (const { lang, url } of everyPage.filter((candidate) => candidate.id === "about")) {
  test(`${url} with the text enlarged and the players' table scrolled to its end is accessible, phone`, async ({ browser }) => {
    const page = await open(browser, PHONE, url);
    await enlargePlayersText(page, 3);
    await setPageHeight(page, mockupHeights[lang].about.phone);
    const box = page.locator("[data-scroll-x]");
    await box.evaluate((element) => {
      element.scrollLeft = element.scrollWidth;
    });
    await expect.poll(() => box.evaluate((element) => element.scrollLeft + element.clientWidth >= element.scrollWidth - 1)).toBe(true);
    expect(await box.evaluate((element) => element.scrollWidth - element.clientWidth), "the box scrolls").toBeGreaterThan(100);
    const name = "#opponents tbody th";
    const shown = await textFacts(page, name);
    const whole = await page.locator(name).first().evaluate((element) => {
      const range = document.createRange();
      range.selectNodeContents(element);
      return range.getBoundingClientRect().width;
    });
    expect(shown.box.width, "part of the first column's first name is cut off").toBeLessThan(whole - 1);

    const results = await new AxeBuilder({ page }).analyze();
    expect(results.incomplete.some((result) => result.id === "color-contrast")).toBe(true);
    await expectAccessible(page, results);
    await page.context().close();
  });
}

// An open menu covers the page under it, so only the header is checked.
for (const url of ["/", "/en/downloads/"]) {
  test(`${url} with the language menu open is accessible, wide`, async ({ browser }) => {
    const page = await open(browser, WIDE, url);
    await page.locator(".lang-button:not([hidden])").click();
    await expect(page.locator("#lang-list")).toBeVisible();
    await expectAccessible(page, await new AxeBuilder({ page }).include(".site-header").analyze(), ".site-header");
    await page.context().close();
  });

  test(`${url} with the language menu open is accessible, phone`, async ({ browser }) => {
    const page = await open(browser, PHONE, url);
    await page.locator(".lang-button:not([hidden])").click();
    await expect(page.locator("#lang-list")).toBeVisible();
    await expectAccessible(page, await new AxeBuilder({ page }).include(".site-header").analyze(), ".site-header");
    await page.context().close();
  });

  test(`${url} with the phone menu open is accessible`, async ({ browser }) => {
    const page = await open(browser, PHONE, url);
    await page.locator(".menu-button:not([hidden])").click();
    await expect(page.locator("#site-menu")).toBeVisible();
    await expectAccessible(page, await new AxeBuilder({ page }).include(".site-header").analyze(), ".site-header");
    await page.context().close();
  });
}
