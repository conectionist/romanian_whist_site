import { expect, test } from "@playwright/test";
import { PAGES_BASE, pagesOrigin } from "./support/servers";
import { keepLanguage, watchErrors } from "./support/site";

// GitHub Pages serves the site under the repository's name and has one 404 page, the Romanian one.
const at = (path: string) => `${pagesOrigin}${PAGES_BASE}${path}`;

test.beforeEach(async ({ context }) => {
  await keepLanguage(context, PAGES_BASE);
});

test("a missing English address ends on the English 404 page", async ({ page }) => {
  await page.goto(at("en/no-such-page/"));
  await expect(page).toHaveURL(at("en/404/"));
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await expect(page.locator("h1")).toHaveText("This card isn't in the deck.");
  await expect(page.getByRole("main").getByRole("link")).toHaveAttribute("href", `${PAGES_BASE}en/`);
});

test("a missing English address deep in the site ends there too", async ({ page }) => {
  await page.goto(at("en/a/b/c?x=1#y"));
  await expect(page).toHaveURL(at("en/404/"));
});

test("a missing address outside English stays on the Romanian 404 page", async ({ page }) => {
  const response = await page.goto(at("no-such-page/"));
  expect(response?.status()).toBe(404);
  await expect(page).toHaveURL(at("no-such-page/"));
  await expect(page.locator("html")).toHaveAttribute("lang", "ro");
  await expect(page.locator("h1")).toHaveText("Cartea asta nu e în pachet.");
});

test("the Romanian 404 page at a depth still finds its files and its links", async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(at("a/b/c/"));
  await page.evaluate(() => document.fonts.ready);
  expect(errors.filter((error) => !error.includes("404"))).toEqual([]);
  await expect(page.locator(".site-header .brand")).toHaveAttribute("href", PAGES_BASE);
  expect(await page.evaluate(() => getComputedStyle(document.body).backgroundImage)).toContain("felt");
  await page.getByRole("button", { name: "RO Limba: română" }).click();
  await page.getByRole("link", { name: "English" }).click();
  await expect(page).toHaveURL(at("en/"));
});

for (const path of ["", "en/", "downloads/", "en/about/"]) {
  test(`${PAGES_BASE}${path} loads under the base path with nothing refused`, async ({ page }) => {
    const errors = watchErrors(page);
    const response = await page.goto(at(path));
    await page.evaluate(() => document.fonts.ready);
    expect(response?.status()).toBe(200);
    expect(errors).toEqual([]);
    for (const href of await page.locator('a[href^="/"]').evaluateAll((links) => links.map((link) => link.getAttribute("href") ?? ""))) {
      expect(href.startsWith(PAGES_BASE), href).toBe(true);
    }
  });
}

test("the language script moves a visitor under the base path", async ({ browser }) => {
  const context = await browser.newContext({ timezoneId: "America/New_York" });
  const page = await context.newPage();
  await page.goto(at("downloads/"));
  expect(page.url()).toBe(at("en/downloads/"));
  await context.close();
});
