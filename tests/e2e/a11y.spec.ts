import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Browser, type Page } from "@playwright/test";
import { groundOf, measure, textFacts, type ContrastResult } from "./support/contrast";
import { KNOWN_GOLD_FAILURES } from "./support/gold";
import { PHONE, WIDE, mockupHeights, setPageHeight } from "./support/mockup";
import { everyPage, keepLanguage } from "./support/site";

type AxeResults = Awaited<ReturnType<AxeBuilder["analyze"]>>;

const sizes = [
  { name: "wide", viewport: WIDE },
  { name: "phone", viewport: PHONE },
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
 * axe can't tell the contrast of text over a picture, and the felt is one: it lists such text as
 * incomplete. Each is measured here against the pixels behind it, and anything else left
 * incomplete fails.
 */
async function expectAccessible(page: Page, pageId: string, results: AxeResults): Promise<void> {
  expect(results.violations.map((violation) => `${violation.id}: ${violation.nodes.map((node) => node.target.join(" ")).join(", ")}`)).toEqual([]);

  const unsettled = results.incomplete.filter((result) => result.id !== "color-contrast");
  expect(unsettled.map((result) => `${result.id}: ${result.nodes.map((node) => node.target.join(" ")).join(", ")}`)).toEqual([]);

  const selectors = results.incomplete.flatMap((result) => result.nodes.map((node) => String(node.target[0])));
  if (selectors.length === 0) {
    return;
  }
  const facts = [];
  for (const selector of selectors) {
    facts.push(await textFacts(page, selector));
  }
  const ground = await groundOf(page);
  const failures = facts.flatMap((fact) => measure(fact, ground)).filter((result) => !result.passes);

  const isKnown = (result: ContrastResult) => result.kind === "gold" && KNOWN_GOLD_FAILURES.some((known) => known.page === pageId && known.color === result.color);
  for (const result of failures.filter(isKnown)) {
    console.log(`known gold title failure, ${pageId}: ${summary(result)}`);
  }
  expect(failures.filter((result) => !isKnown(result)).map(summary)).toEqual([]);
}

for (const { name, viewport } of sizes) {
  for (const { lang, id, url } of everyPage) {
    test(`${url} is accessible, ${name}`, async ({ browser }) => {
      const page = await open(browser, viewport, url);
      if (id !== "notFound") {
        await setPageHeight(page, mockupHeights[lang][id][name]);
      }
      const results = await new AxeBuilder({ page }).analyze();
      // Every text of these pages is over the felt, so a run that measures none has gone wrong.
      expect(results.incomplete.some((result) => result.id === "color-contrast")).toBe(true);
      await expectAccessible(page, id, results);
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
    await expectAccessible(page, "menu", await new AxeBuilder({ page }).include(".site-header").analyze());
    await page.context().close();
  });

  test(`${url} with the language menu open is accessible, phone`, async ({ browser }) => {
    const page = await open(browser, PHONE, url);
    await page.locator(".lang-button:not([hidden])").click();
    await expect(page.locator("#lang-list")).toBeVisible();
    await expectAccessible(page, "menu", await new AxeBuilder({ page }).include(".site-header").analyze());
    await page.context().close();
  });

  test(`${url} with the phone menu open is accessible`, async ({ browser }) => {
    const page = await open(browser, PHONE, url);
    await page.locator(".menu-button:not([hidden])").click();
    await expect(page.locator("#site-menu")).toBeVisible();
    await expectAccessible(page, "menu", await new AxeBuilder({ page }).include(".site-header").analyze());
    await page.context().close();
  });
}
