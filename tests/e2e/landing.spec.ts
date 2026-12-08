import { expect, test, type Browser, type BrowserContextOptions } from "@playwright/test";
import { PICK_KEY, VISIT_KEY, notFound } from "./support/site";

// These start with nothing stored, as a visitor does: the language script is what they test.

const GOOGLEBOT = "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)";

async function land(browser: Browser, options: BrowserContextOptions, url: string, pick?: string) {
  const context = await browser.newContext(options);
  if (pick !== undefined) {
    await context.addInitScript(({ key, value }) => localStorage.setItem(key, value), { key: PICK_KEY, value: pick });
  }
  const page = await context.newPage();
  await page.goto(url);
  return { context, page, path: () => new URL(page.url()).pathname };
}

const cases = [
  ["Europe/Bucharest", "/", "/"],
  ["Europe/Bucharest", "/en/", "/"],
  ["Europe/Bucharest", "/en/downloads/", "/downloads/"],
  ["Europe/Chisinau", "/", "/"],
  ["Europe/Chisinau", "/en/about/", "/about/"],
  ["America/New_York", "/", "/en/"],
  ["America/New_York", "/en/", "/en/"],
  ["America/New_York", "/screenshots/", "/en/screenshots/"],
  ["Europe/London", "/about/", "/en/about/"],
  ["UTC", "/", "/"],
  ["UTC", "/en/", "/en/"],
] as const;

for (const [timezoneId, from, to] of cases) {
  test(`${timezoneId}: landing on ${from} ends on ${to}`, async ({ browser }) => {
    const { context, page, path } = await land(browser, { timezoneId }, from);
    expect(path()).toBe(to);
    await expect(page.locator("html")).toHaveAttribute("lang", to.startsWith("/en/") ? "en" : "ro");
    await context.close();
  });
}

test("the second page of a visit is never moved", async ({ browser }) => {
  const { context, page, path } = await land(browser, { timezoneId: "America/New_York" }, "/");
  expect(path()).toBe("/en/");
  await page.goto("/downloads/");
  expect(path()).toBe("/downloads/");
  await page.getByRole("navigation", { name: "Principal" }).getByRole("link", { name: "Despre" }).click();
  await expect(page).toHaveURL(/\/about\/$/);
  expect(path()).toBe("/about/");
  await context.close();
});

for (const [timezoneId, pick, from, to] of [
  ["America/New_York", "ro", "/", "/"],
  ["America/New_York", "ro", "/en/about/", "/about/"],
  ["Europe/Bucharest", "en", "/", "/en/"],
  ["Europe/Bucharest", "en", "/en/", "/en/"],
  ["UTC", "en", "/downloads/", "/en/downloads/"],
] as const) {
  test(`a stored pick of ${pick} wins over ${timezoneId}: ${from} ends on ${to}`, async ({ browser }) => {
    const { context, path } = await land(browser, { timezoneId }, from, pick);
    expect(path()).toBe(to);
    await context.close();
  });
}

test("a pick made in the menu is kept, and wins on the next visit", async ({ browser }) => {
  const context = await browser.newContext({ timezoneId: "America/New_York" });
  const page = await context.newPage();
  await page.goto("/en/downloads/");
  await page.getByRole("button", { name: "EN Language: English" }).click();
  await page.getByRole("link", { name: "Română" }).click();
  await expect(page).toHaveURL(/\/downloads\/$/);
  expect(new URL(page.url()).pathname).toBe("/downloads/");
  expect(await page.evaluate((key) => localStorage.getItem(key), PICK_KEY)).toBe("ro");

  // A new tab is a new visit, with the pick still stored.
  const next = await context.newPage();
  await next.goto("/en/about/");
  expect(new URL(next.url()).pathname).toBe("/about/");
  await context.close();
});

test("a language opened in a new tab with the middle button is a pick too", async ({ browser }) => {
  const context = await browser.newContext({ timezoneId: "America/New_York" });
  const page = await context.newPage();
  await page.goto("/en/about/");
  await page.getByRole("button", { name: "EN Language: English" }).click();
  const opened = context.waitForEvent("page");
  await page.getByRole("link", { name: "Română" }).click({ button: "middle" });
  const tab = await opened;
  await tab.waitForLoadState();
  expect(new URL(tab.url()).pathname).toBe("/about/");
  await expect(tab.locator("html")).toHaveAttribute("lang", "ro");
  expect(await page.evaluate((key) => localStorage.getItem(key), PICK_KEY)).toBe("ro");
  await context.close();
});

for (const [name, userAgent] of [
  ["AhrefsBot", "Mozilla/5.0 (compatible; AhrefsBot/7.0; +http://ahrefs.com/robot/)"],
  ["GPTBot", "Mozilla/5.0 (compatible; GPTBot/1.2; +https://openai.com/gptbot)"],
] as const) {
  test(`a crawler that names itself in CamelCase is not moved: ${name}`, async ({ browser }) => {
    const { context, path } = await land(browser, { timezoneId: "America/New_York", userAgent }, "/");
    expect(path()).toBe("/");
    await context.close();
  });
}

test("a crawler is not moved", async ({ browser }) => {
  const { context, path } = await land(browser, { timezoneId: "America/New_York", userAgent: GOOGLEBOT }, "/");
  expect(path()).toBe("/");
  await context.close();
});

test("a 404 page is not moved", async ({ browser }) => {
  const abroad = await land(browser, { timezoneId: "America/New_York" }, notFound.ro);
  await expect(abroad.page.locator("html")).toHaveAttribute("lang", "ro");
  expect(abroad.path()).toBe(notFound.ro);
  await abroad.context.close();

  const home = await land(browser, { timezoneId: "Europe/Bucharest" }, notFound.en);
  await expect(home.page.locator("html")).toHaveAttribute("lang", "en");
  expect(home.path()).toBe(notFound.en);
  await home.context.close();
});

test("the query and the #section are kept", async ({ browser }) => {
  const { context, page } = await land(browser, { timezoneId: "America/New_York" }, "/about/?from=test#rules");
  const url = new URL(page.url());
  expect(url.pathname + url.search + url.hash).toBe("/en/about/?from=test#rules");
  await context.close();
});

test("the back button leaves the site instead of returning to the page that moved", async ({ browser }) => {
  const context = await browser.newContext({ timezoneId: "America/New_York" });
  const page = await context.newPage();
  await page.goto("about:blank");
  await page.goto("/");
  expect(new URL(page.url()).pathname).toBe("/en/");
  await page.goBack();
  expect(page.url()).toBe("about:blank");
  await context.close();
});

test("the visit is marked on its first page", async ({ browser }) => {
  const { context, page } = await land(browser, { timezoneId: "Europe/Bucharest" }, "/");
  expect(await page.evaluate((key) => sessionStorage.getItem(key), VISIT_KEY)).not.toBeNull();
  expect(await page.evaluate((key) => localStorage.getItem(key), PICK_KEY)).toBeNull();
  await context.close();
});

test("without JavaScript the page stays as asked", async ({ browser }) => {
  const { context, path } = await land(browser, { timezoneId: "America/New_York", javaScriptEnabled: false }, "/");
  expect(path()).toBe("/");
  await context.close();
});
