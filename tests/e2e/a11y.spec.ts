import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Browser, type Page } from "@playwright/test";
import { groundOf, measure, textFacts, type ContrastResult } from "./support/contrast";
import { PHONE, WIDE, mockupHeights, setPageHeight } from "./support/mockup";
import { everyPage, keepLanguage } from "./support/site";

type AxeResults = Awaited<ReturnType<AxeBuilder["analyze"]>>;

const sizes = [
  { name: "wide", viewport: WIDE },
  { name: "phone", viewport: PHONE },
  // Below about 1100 px Home's hero is one column, with its text next to the glow's centre, so the widths between the two need a check of their own.
  { name: "tablet", viewport: { width: 768, height: 1024 } },
] as const;

// The pixel check adds a style of its own, which the content-security-policy of the image would refuse.
async function open(browser: Browser, viewport: { width: number; height: number }, url: string): Promise<Page> {
  const context = await browser.newContext({ bypassCSP: true, viewport });
  await keepLanguage(context);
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

  const unsettled = results.incomplete.filter((result) => result.id !== "color-contrast");
  expect(unsettled.map((result) => `${result.id}: ${result.nodes.map((node) => node.target.join(" ")).join(", ")}`)).toEqual([]);

  const gold = await page.locator(within).evaluate((scope) => {
    const clipped = [...scope.querySelectorAll<HTMLElement>("*")].filter((element) => getComputedStyle(element).backgroundClip === "text");
    clipped.forEach((element, index) => element.setAttribute("data-gold-check", String(index)));
    return clipped.map((element, index) => `${element.tagName.toLowerCase()}[data-gold-check="${index}"]`);
  });
  const selectors = [...results.incomplete.flatMap((result) => result.nodes.map((node) => String(node.target[0]))), ...gold];
  if (selectors.length === 0) {
    return [];
  }
  const facts = [];
  for (const selector of selectors) {
    facts.push(await textFacts(page, selector));
  }
  const ground = await groundOf(page);
  const measured = facts.flatMap((fact) => measure(fact, ground));
  expect(measured.filter((result) => !result.passes).map(summary)).toEqual([]);
  return measured;
}

for (const { name, viewport } of sizes) {
  for (const { lang, id, url } of everyPage) {
    test(`${url} is accessible, ${name}`, async ({ browser }) => {
      const page = await open(browser, viewport, url);
      if (id !== "notFound" && name !== "tablet") {
        await setPageHeight(page, mockupHeights[lang][id][name]);
      }
      const results = await new AxeBuilder({ page }).analyze();
      // Every text of these pages is over the felt, so a run that measures none has gone wrong.
      expect(results.incomplete.some((result) => result.id === "color-contrast")).toBe(true);
      const measured = await expectAccessible(page, results);
      const title = measured.filter((result) => result.kind === "gold" && result.selector.startsWith("h1["));
      expect(title.length, "each colour of the title's gradient is measured").toBeGreaterThanOrEqual(3);
      await page.context().close();
    });
  }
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
