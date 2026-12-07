import type { Locator, Page } from "@playwright/test";
import { en } from "../../src/i18n/en";
import { PHONE } from "./support/mockup";
import { PICK_KEY, address, answerOutsiders, expect, langs, pages, test } from "./support/site";

const words = {
  ro: { nav: "Principal", language: "Limba: română", menu: "Meniu", links: { downloads: "Descărcări", screenshots: "Imagini", about: "Despre" }, play: "Joacă online" },
  en: { nav: "Main", language: "Language: English", menu: "Menu", links: { downloads: "Downloads", screenshots: "Screenshots", about: "About" }, play: "Play Online" },
};

/** A tap by a real touch, the browser's own input: a made-up click would not tell a finger from a mouse. */
async function tap(page: Page, target: Locator): Promise<void> {
  const box = await target.boundingBox();
  if (!box) {
    throw new Error("There is nothing in view to tap.");
  }
  const touch = await page.context().newCDPSession(page);
  await touch.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: box.x + box.width / 2, y: box.y + box.height / 2 }] });
  await touch.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await touch.detach();
}

for (const lang of langs) {
  for (const { id, path } of pages) {
    test(`${address(lang, path)}: the header marks the current page and links the others`, async ({ page }) => {
      await page.goto(address(lang, path));
      const nav = page.getByRole("navigation", { name: words[lang].nav });
      const current = nav.locator('.nav-links [aria-current="page"]');
      if (id === "home") {
        await expect(current).toHaveCount(0);
      } else {
        await expect(current).toHaveCount(1);
        await expect(current).toHaveText(words[lang].links[id]);
      }
      for (const [key, label] of Object.entries(words[lang].links)) {
        await expect(nav.locator(".nav-links").getByRole("link", { name: label })).toHaveAttribute("href", address(lang, `/${key}/`));
      }
      await expect(nav.locator(".nav-links").getByRole("link", { name: words[lang].play })).toHaveAttribute("href", "https://whist.akdscloud.eu");
      await expect(page.locator(".site-header .brand")).toHaveAttribute("href", address(lang, "/"));
      await expect(nav.locator(".lang-button:not([hidden]) .code")).toHaveText(lang.toUpperCase());
    });
  }
}

test("the language menu opens with the mouse and goes to the same page in the other language", async ({ page }) => {
  await page.goto("/downloads/");
  const button = page.getByRole("button", { name: "RO Limba: română" });
  const list = page.locator("#lang-list");
  await expect(button).toHaveAttribute("aria-expanded", "false");
  await expect(list).toBeHidden();

  await button.click();
  await expect(button).toHaveAttribute("aria-expanded", "true");
  await expect(list).toBeVisible();
  await expect(list.getByRole("link")).toHaveText(["English", "Română"]);
  await expect(list.locator('[aria-current="true"]')).toHaveText("Română");
  await expect(list.getByRole("link", { name: "English" })).toHaveAttribute("lang", "en");

  await list.getByRole("link", { name: "English" }).click();
  await expect(page).toHaveURL(/\/en\/downloads\/$/);
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  expect(await page.evaluate((key) => localStorage.getItem(key), PICK_KEY)).toBe("en");
});

test("the language menu works with the keyboard, and keeps the #section", async ({ page }) => {
  await page.goto("/en/about/#rules");
  const button = page.getByRole("button", { name: "EN Language: English" });
  await button.focus();
  await page.keyboard.press("Enter");
  await expect(page.locator("#lang-list")).toBeVisible();

  await page.keyboard.press("Escape");
  await expect(page.locator("#lang-list")).toBeHidden();
  await expect(button).toBeFocused();

  await page.keyboard.press("Space");
  await expect(page.locator("#lang-list")).toBeVisible();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "English" })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "Română" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/about\/#rules$/);
  expect(new URL(page.url()).pathname).toBe("/about/");
});

test("a click outside closes the language menu", async ({ page }) => {
  await page.goto("/en/");
  await page.getByRole("button", { name: "EN Language: English" }).click();
  await expect(page.locator("#lang-list")).toBeVisible();
  await page.locator("main").click({ position: { x: 20, y: 20 } });
  await expect(page.locator("#lang-list")).toBeHidden();
});

test("the language menu closes when the focus tabs out of it", async ({ page, browserName }) => {
  await page.goto("/en/");
  const button = page.getByRole("button", { name: "EN Language: English" });
  await button.focus();
  await page.keyboard.press("Enter");
  await page.keyboard.press("Tab");
  await page.keyboard.press("Tab");
  await expect(page.locator("#lang-list")).toBeVisible();
  await page.keyboard.press("Tab");
  await expect(page.locator("#lang-list")).toBeHidden();
  await expect(button).toHaveAttribute("aria-expanded", "false");

  // Playwright's WebKit leaves a Shift+Tab after a click where it is, so the click is for the other two browsers.
  if (browserName !== "webkit") {
    await button.click();
    await expect(page.locator("#lang-list")).toBeVisible();
    await page.keyboard.press("Shift+Tab");
    await expect(page.locator("#lang-list")).toBeHidden();
  }
});

test("a page that comes back from the back button has its menu closed", async ({ page }) => {
  await page.goto("/en/");
  await page.getByRole("button", { name: "EN Language: English" }).click();
  await expect(page.locator("#lang-list")).toBeVisible();
  // What the browser sends a page it kept whole and shows again.
  await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true })));
  await expect(page.locator("#lang-list")).toBeHidden();
  await expect(page.getByRole("button", { name: "EN Language: English" })).toHaveAttribute("aria-expanded", "false");
});

test("the skip link is the first thing the keyboard reaches, and goes to the page's content", async ({ page }) => {
  await page.goto("/en/about/");
  await page.keyboard.press("Tab");
  const skip = page.getByRole("link", { name: "Skip to content" });
  await expect(skip).toBeFocused();
  await expect(skip).toBeInViewport();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/#main$/);
});

test("a 404 page's language menu leads to the other language's home", async ({ page }) => {
  await page.goto("/en/404/");
  await page.getByRole("button", { name: "EN Language: English" }).click();
  await expect(page.getByRole("link", { name: "Română" })).toHaveAttribute("href", "/");
  await expect(page.getByRole("link", { name: "English" })).toHaveAttribute("href", "/en/");
});

test.describe("at 390 px", () => {
  test.use({ viewport: PHONE });

  test("the links fold behind the Menu button", async ({ page }) => {
    await page.goto("/en/screenshots/");
    await expect(page.locator(".nav-links")).toBeHidden();
    const button = page.getByRole("navigation", { name: "Main" }).getByRole("button", { name: "Menu" });
    const panel = page.locator("#site-menu");
    await expect(button).toHaveAttribute("aria-expanded", "false");
    await expect(button).toHaveAttribute("aria-controls", "site-menu");
    await expect(panel).toBeHidden();

    await button.click();
    await expect(button).toHaveAttribute("aria-expanded", "true");
    await expect(panel).toBeVisible();
    // The game's link opens a new tab, which it says after its text.
    await expect(panel.getByRole("link")).toHaveText([`Play Online ${en.newTab}`, "Downloads", "Screenshots", "About"]);
    await expect(panel.locator('[aria-current="page"]')).toHaveText("Screenshots");
    for (const link of await panel.getByRole("link").all()) {
      expect((await link.boundingBox())?.height).toBeGreaterThanOrEqual(52);
    }

    await panel.getByRole("link", { name: "About" }).click();
    await expect(page).toHaveURL(/\/en\/about\/$/);
    await expect(page.locator("#site-menu")).toBeHidden();
  });

  test("opening one menu closes the other", async ({ page }) => {
    await page.goto("/");
    const menu = page.getByRole("button", { name: "Meniu" });
    const language = page.getByRole("button", { name: "RO Limba: română" });
    await menu.click();
    await expect(page.locator("#site-menu")).toBeVisible();
    await language.click();
    await expect(page.locator("#lang-list")).toBeVisible();
    await expect(page.locator("#site-menu")).toBeHidden();
    await expect(menu).toHaveAttribute("aria-expanded", "false");
    await menu.click();
    await expect(page.locator("#site-menu")).toBeVisible();
    await expect(page.locator("#lang-list")).toBeHidden();
    await expect(language).toHaveAttribute("aria-expanded", "false");
  });

  test("the phone menu closes when the focus tabs out of it", async ({ page }) => {
    await page.goto("/en/");
    const menu = page.getByRole("navigation", { name: "Main" }).getByRole("button", { name: "Menu" });
    await menu.focus();
    await page.keyboard.press("Enter");
    for (let link = 0; link < 4; link += 1) {
      await page.keyboard.press("Tab");
      await expect(page.locator("#site-menu")).toBeVisible();
    }
    await page.keyboard.press("Tab");
    await expect(page.locator("#site-menu")).toBeHidden();
    await expect(menu).toHaveAttribute("aria-expanded", "false");
  });

  test("Escape closes the phone menu and gives the button the focus", async ({ page }) => {
    await page.goto("/");
    const menu = page.getByRole("button", { name: "Meniu" });
    await menu.click();
    await page.keyboard.press("Tab");
    await page.keyboard.press("Escape");
    await expect(page.locator("#site-menu")).toBeHidden();
    await expect(menu).toBeFocused();
  });

  for (const lang of langs) {
    const { play, menu: menuName, nav } = words[lang];
    const game = "https://whist.akdscloud.eu/";

    test(`${address(lang, "/")}: Enter on the menu's Play Online opens a new tab, shuts the menu and gives the button the focus`, async ({ page, context, baseURL, browserName }) => {
      test.skip(browserName === "firefox", "Firefox does not draw a keyboard ring on a button that script focuses while the tab it opened has the focus");
      await answerOutsiders(context, baseURL);
      await page.goto(address(lang, "/"));
      const menu = page.getByRole("navigation", { name: nav }).getByRole("button", { name: menuName });
      const panel = page.locator("#site-menu");
      const before = page.url();
      await menu.focus();
      await page.keyboard.press("Enter");
      await page.keyboard.press("Tab");
      await expect(panel.getByRole("link", { name: play })).toBeFocused();

      const [popup] = await Promise.all([context.waitForEvent("page"), page.keyboard.press("Enter")]);
      await expect(popup).toHaveURL(game);
      await expect(menu).toHaveAttribute("aria-expanded", "false");
      await expect(panel).toBeHidden();
      await expect(menu).toBeFocused();
      // The keyboard led to the button, so it shows where the focus is.
      expect(await menu.evaluate((button) => button.matches(":focus-visible"))).toBe(true);
      expect(page.url()).toBe(before);
      await popup.close();
    });

    test(`${address(lang, "/")}: a link of the menu that stays in the site goes there in the same tab`, async ({ page, context }) => {
      await page.goto(address(lang, "/"));
      await page.getByRole("navigation", { name: nav }).getByRole("button", { name: menuName }).click();
      await page.locator("#site-menu").getByRole("link", { name: words[lang].links.downloads }).click();
      await expect(page).toHaveURL(new RegExp(`${address(lang, "/downloads/")}$`));
      expect(context.pages()).toHaveLength(1);
    });
  }

  test.describe("with a finger", () => {
    test.use({ hasTouch: true });
    test.skip(({ browserName }) => browserName !== "chromium", "a touch is sent through Chromium's protocol");

    for (const lang of langs) {
      const { play, menu: menuName, nav } = words[lang];

      test(`${address(lang, "/")}: a tap on the menu's Play Online opens a new tab and shuts the menu, with no ring on the button`, async ({ page, context, baseURL }) => {
        await answerOutsiders(context, baseURL);
        await page.goto(address(lang, "/"));
        const menu = page.getByRole("navigation", { name: nav }).getByRole("button", { name: menuName });
        const panel = page.locator("#site-menu");
        await tap(page, menu);
        await expect(panel).toBeVisible();
        const before = page.url();

        const [popup] = await Promise.all([context.waitForEvent("page"), tap(page, panel.getByRole("link", { name: play }))]);
        await expect(popup).toHaveURL("https://whist.akdscloud.eu/");
        await expect(menu).toHaveAttribute("aria-expanded", "false");
        await expect(panel).toBeHidden();
        expect(page.url()).toBe(before);
        // The focus is on the button, which a finger's tap left without a ring.
        await expect(menu).toBeFocused();
        expect(await menu.evaluate((button) => button.matches(":focus-visible"))).toBe(false);
        await popup.close();
      });
    }
  });
});

test.describe("without JavaScript", () => {
  test.use({ javaScriptEnabled: false });

  test("the language menu is a <details> that goes to the other language", async ({ page }) => {
    await page.goto("/about/");
    await expect(page.locator("button[data-disclosure]").first()).toBeHidden();
    const summary = page.locator(".lang summary");
    await expect(page.locator("#lang-list")).toBeHidden();
    await summary.click();
    await expect(page.locator("#lang-list")).toBeVisible();
    await page.locator("#lang-list").getByRole("link", { name: "English" }).click();
    await expect(page).toHaveURL(/\/en\/about\/$/);
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
  });

  test("the phone menu is a <details> whose links work, and one menu closes the other", async ({ page }) => {
    await page.setViewportSize(PHONE);
    await page.goto("/en/");
    const summary = page.locator(".menu summary");
    await expect(page.locator("#site-menu")).toBeHidden();
    await summary.click();
    await expect(page.locator("#site-menu")).toBeVisible();

    await page.locator(".lang summary").click();
    await expect(page.locator("#lang-list")).toBeVisible();
    await expect(page.locator("#site-menu")).toBeHidden();

    await summary.click();
    await page.locator("#site-menu").getByRole("link", { name: "Downloads" }).click();
    await expect(page).toHaveURL(/\/en\/downloads\/$/);
  });
});
