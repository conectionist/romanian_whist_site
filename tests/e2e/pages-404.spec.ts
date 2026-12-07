import { expect, test } from "@playwright/test";
import { PAGES_SITE_URL } from "../../tools/pages.mjs";
import { expectInlineCodeRefused } from "./support/csp";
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
  const errors = watchErrors(page, { missingPage: true });
  await page.goto(at("a/b/c/"));
  await page.evaluate(() => document.fonts.ready);
  expect(errors).toEqual([]);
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

// The server sends no header, as Pages sends none, so the page's own <meta> is the only policy there is. A missing page at three
// levels down is the Romanian 404 page, served from the root, whose files and links are all absolute.
for (const [where, path] of [
  ["the base path's root", ""],
  ["three levels down", "a/b/c/"],
] as const) {
  test(`the Pages build refuses inline code, at ${where}`, async ({ page }) => {
    await page.goto(at(path));
    await expectInlineCodeRefused(page);
  });
}

for (const path of ["", "en/", "downloads/", "en/about/"]) {
  test(`${PAGES_BASE}${path} names a sharing picture under the base path that answers`, async ({ page, request }) => {
    await page.goto(at(path));
    const image = new URL((await page.locator('meta[property="og:image"]').getAttribute("content")) ?? "");
    expect(image.origin).toBe(PAGES_SITE_URL);
    expect(image.pathname.startsWith(PAGES_BASE)).toBe(true);
    expect(new URL((await page.locator('meta[property="og:url"]').getAttribute("content")) ?? "").pathname).toBe(`${PAGES_BASE}${path}`);
    // The test server is not the address the build names, so the picture is asked of it by its path.
    const answer = await request.get(`${pagesOrigin}${image.pathname}`);
    expect(answer.status()).toBe(200);
    expect(answer.headers()["content-type"]).toBe("image/jpeg");
  });
}

// The viewer asks whether the picture that came is the one it asked for by address, which the base path is part of.
test("the viewer under the base path shows its picture", async ({ page }) => {
  await page.goto(at("screenshots/"));
  await page.locator("a[data-tile]").first().click();
  const picture = page.locator("#screenshot-viewer img");
  await expect(picture).toBeVisible();
  const shown = await picture.evaluate((image: HTMLImageElement) => ({ width: image.naturalWidth, path: new URL(image.currentSrc).pathname }));
  expect(shown.width).toBe(1920);
  expect(shown.path.startsWith(PAGES_BASE)).toBe(true);
});

test("robots.txt names the sitemap under the base path, and the sitemap is there", async ({ request }) => {
  const robots = await request.get(at("robots.txt"));
  expect(robots.status()).toBe(200);
  const lines = (await robots.text()).split("\n");
  expect(lines.filter((line) => line.startsWith("Sitemap:"))).toEqual([`Sitemap: ${PAGES_SITE_URL}${PAGES_BASE}sitemap-index.xml`]);
  expect((await request.get(at("sitemap-index.xml"))).status()).toBe(200);
});

test("the language script moves a visitor under the base path", async ({ browser }) => {
  const context = await browser.newContext({ timezoneId: "America/New_York" });
  const page = await context.newPage();
  await page.goto(at("downloads/"));
  expect(page.url()).toBe(at("en/downloads/"));
  await context.close();
});
