import { en } from "../../src/i18n/en";
import { ro } from "../../src/i18n/ro";
import { PHONE, WIDE } from "./support/mockup";
import { address, expect, gameAddress, langs, test } from "./support/site";
import type { Page } from "@playwright/test";

// The expected text is the dictionaries', so a changed word is changed once.
const dictionaries = { en, ro };

const screenshots = { en: "desktop-your-turn", ro: "desktop-ro-bidding" } as const;

/** The four features one under the other: the same left edge and width, each lower than the last. */
async function expectOneColumn(page: Page): Promise<void> {
  const boxes = await page.locator(".features li").evaluateAll((items) =>
    items.map((item) => {
      const { x, y, width } = item.getBoundingClientRect();
      return { x: Math.round(x), y, width: Math.round(width) };
    }),
  );
  expect(boxes).toHaveLength(4);
  expect(new Set(boxes.map((box) => box.x)).size, "the same left edge").toBe(1);
  expect(new Set(boxes.map((box) => box.width)).size, "the same width").toBe(1);
  expect(boxes.map((box) => box.y)).toEqual([...boxes.map((box) => box.y)].sort((a, b) => a - b));
}

for (const lang of langs) {
  const text = dictionaries[lang];
  const home = text.home;
  const url = address(lang, "/");

  test.describe(url, () => {
    test.beforeEach(async ({ page }) => {
      await page.goto(url);
    });

    test("the hero says what the game is, and its two buttons go to the game and to Downloads", async ({ page }) => {
      const hero = page.locator("section.hero");
      await expect(hero.getByRole("heading", { level: 1 })).toHaveText(home.titleLines.join(" "));
      await expect(hero.getByText(home.tagline, { exact: true })).toBeVisible();
      await expect(hero.getByText(home.intro, { exact: true })).toBeVisible();
      // The game opens in a new tab, and the link says so after its text.
      await expect(hero.getByRole("link", { name: `${home.playOnline} ${dictionaries[lang].newTab}`, exact: true })).toHaveAttribute("href", gameAddress[lang]);
      await expect(hero.getByRole("link", { name: home.download, exact: true })).toHaveAttribute("href", address(lang, "/downloads/"));
    });

    test("describes the game in structured data that parses and names the game and this page", async ({ page }) => {
      const blocks = page.locator('script[type="application/ld+json"]');
      await expect(blocks).toHaveCount(1);
      const data = JSON.parse((await blocks.textContent()) ?? "");
      expect(data["@context"]).toBe("https://schema.org");
      expect(data["@type"]).toBe("VideoGame");
      expect(data.name).toBe(text.brand);
      expect(data.url).toBe(await page.locator('link[rel="canonical"]').getAttribute("href"));
      expect(data.downloadUrl).toBe(new URL(address(lang, "/downloads/"), data.url).href);
      expect(data.potentialAction).toEqual({ "@type": "PlayAction", target: gameAddress[lang] });
      expect(new URL(data.image).pathname).toBe(`/og/${lang}.jpg`);
    });

    test("the row of clients has four items, and Android is not a link", async ({ page }) => {
      const row = page.getByRole("list", { name: home.availableAs });
      await expect(row.getByRole("listitem")).toHaveText([text.clients.desktop, text.clients.terminal, text.clients.browser, home.androidSoon]);
      await expect(row.getByRole("link")).toHaveCount(0);
    });

    test("the card fan is decoration: hidden from screen readers, five cards with no alt text", async ({ page }) => {
      const fan = page.locator(".fan");
      await expect(fan).toHaveAttribute("aria-hidden", "true");
      const cards = fan.locator("img");
      await expect(cards).toHaveCount(5);
      for (let index = 0; index < 5; index += 1) {
        await expect(cards.nth(index)).toHaveAttribute("alt", "");
      }
      // 10 of spades, jack of diamonds, queen of clubs, king of hearts, ace of spades.
      const files = await cards.evaluateAll((images) => images.map((image) => (image.getAttribute("src") ?? "").replace(/^.*\/(\w+)\..*$/, "$1")));
      expect(files).toEqual(["TS", "JD", "QC", "KH", "AS"]);
      await expect(page.getByRole("img")).toHaveCount(1);
    });

    test("the four features each have a heading and a line", async ({ page }) => {
      const features = page.getByRole("region", { name: home.featuresLabel });
      const list = Object.values(home.features);
      expect(list).toHaveLength(4);
      await expect(features.getByRole("heading", { level: 2 })).toHaveText(list.map((feature) => feature.title));
      await expect(features.locator("li > p")).toHaveText(list.map((feature) => feature.text));
    });

    test("the screenshot is this language's, with its alt text, lazy, sized, and links to Screenshots", async ({ page, browserName }) => {
      test.skip(browserName === "firefox", "Playwright's Firefox crashes the page when evaluateAll runs through a role locator");
      const section = page.getByRole("region", { name: home.lookTitle });
      await expect(section.getByRole("heading", { level: 2 })).toHaveText(home.lookTitle);
      const picture = section.getByRole("img", { name: home.lookAlt });
      await expect(picture).toHaveAttribute("src", new RegExp(`/${screenshots[lang]}\\.`));
      await expect(picture).toHaveAttribute("loading", "lazy");
      await expect(picture).toHaveAttribute("width", /^\d+$/);
      await expect(picture).toHaveAttribute("height", /^\d+$/);
      const types = await section.locator("picture source").evaluateAll((sources) => sources.map((source) => source.getAttribute("type")));
      expect(types).toEqual(["image/avif", "image/webp"]);
      await expect(section.locator("figcaption span")).toHaveText(home.lookCaption);
      await expect(section.getByRole("link", { name: home.moreShots })).toHaveAttribute("href", address(lang, "/screenshots/"));
    });

    test("how to play has three numbered steps, and links to the rules", async ({ page }) => {
      const how = page.getByRole("region", { name: home.howTitle });
      await expect(how.getByRole("heading", { level: 2 })).toHaveText(home.howTitle);
      await expect(how.getByText(home.howSub, { exact: true })).toBeVisible();
      const steps = [home.steps.bid, home.steps.play, home.steps.score];
      await expect(how.getByRole("heading", { level: 3 })).toHaveText(steps.map((step) => step.title));
      await expect(how.locator("ol > li > p")).toHaveText(steps.map((step) => step.text));
      await expect(how.locator("ol > li > .number")).toHaveText(["1", "2", "3"]);
      await expect(how.getByRole("link", { name: home.fullRules })).toHaveAttribute("href", address(lang, "/about/#rules"));
    });

    test("the platforms band links Desktop and Terminal to Downloads, Browser to the game, and Android to nothing", async ({ page }) => {
      const band = page.getByRole("region", { name: home.platformsLabel });
      await expect(band.getByRole("heading", { level: 2 })).toHaveText(home.bandTitle);
      await expect(band.getByRole("link", { name: home.bandDesktop })).toHaveAttribute("href", address(lang, "/downloads/"));
      await expect(band.getByRole("link", { name: home.bandTerminal })).toHaveAttribute("href", address(lang, "/downloads/"));
      await expect(band.getByRole("link", { name: home.bandBrowser })).toHaveAttribute("href", gameAddress[lang]);
      await expect(band.getByRole("link")).toHaveCount(3);
      const android = band.getByText(home.bandAndroid, { exact: true });
      await expect(android).toBeVisible();
      expect(await android.evaluate((element) => element.tagName)).toBe("SPAN");
    });

    test.describe("the wide layout", () => {
      test.use({ viewport: WIDE });

      test("the fan is beside the text, and the two are centred on each other", async ({ page }) => {
        const intro = (await page.locator(".intro").boundingBox())!;
        const fan = (await page.locator(".fan").boundingBox())!;
        expect(fan.x).toBeGreaterThanOrEqual(intro.x + intro.width);
        expect(Math.abs(intro.y + intro.height / 2 - (fan.y + fan.height / 2))).toBeLessThanOrEqual(1);
        const columns = new Set(await page.locator(".features li").evaluateAll((items) => items.map((item) => Math.round(item.getBoundingClientRect().top))));
        expect(columns.size, "the four features are in one row").toBe(1);
      });
    });

    test.describe("the phone layout", () => {
      test.use({ viewport: PHONE });

      test("the fan is under the buttons, and the features are one column", async ({ page }) => {
        const actions = (await page.locator(".actions").boundingBox())!;
        const clients = (await page.locator(".clients").boundingBox())!;
        const fan = (await page.locator(".fan").boundingBox())!;
        expect(fan.y).toBeGreaterThanOrEqual(actions.y + actions.height);
        expect(fan.y).toBeGreaterThanOrEqual(clients.y + clients.height);
        await expectOneColumn(page);
      });
    });

    // Wide enough for two columns of the grid's minimum width, and still the phone layout.
    test.describe("the widest phone layout", () => {
      test.use({ viewport: { width: 560, height: 900 } });

      test("the features are one column", async ({ page }) => {
        await expectOneColumn(page);
      });
    });
  });
}
