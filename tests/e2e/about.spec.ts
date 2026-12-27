import type { Browser, Locator, Page } from "@playwright/test";
import sharp from "sharp";
import { computerPlayers } from "../../src/data/computer-players";
import { links } from "../../src/data/links";
import { repos } from "../../src/data/repos";
import { en } from "../../src/i18n/en";
import { ro } from "../../src/i18n/ro";
import { PHONE, WIDE } from "./support/mockup";
import { address, expect, keepLanguage, langs, test, watchErrors, type Lang } from "./support/site";
import { enlargePlayersText, enlargePlayersTextBeforeLoad } from "./support/text-scale";

const dictionaries = { en, ro };
const other = (lang: Lang): Lang => (lang === "ro" ? "en" : "ro");
const GOOGLE = "The Android robot is reproduced or modified from work created and shared by Google and used according to terms described in the Creative Commons 3.0 Attribution License.";
// The colours of --good and --bad, as the browser writes them.
const GOOD = "rgb(159, 220, 179)";
const BAD = "rgb(242, 165, 142)";

/** What a sentence says to the eye: its text without the phrase that a screen reader adds to its links that open a new tab. */
const drawnText = (sentence: Locator) =>
  sentence.evaluate((element) => {
    const copy = element.cloneNode(true) as Element;
    copy.querySelectorAll(".visually-hidden").forEach((hidden) => hidden.remove());
    return copy.textContent;
  });

/** Waits until the page is at exactly this path and hash: a link into the other language's page, whose path ends the same way, does not pass. */
const expectAt = (page: Page, path: string, hash: string) => expect(page).toHaveURL((at) => at.pathname + at.hash === `${path}#${hash}`);

/** A phone, with a touch screen, and with the players' table's text enlarged `scale` times where a number is given. */
async function phone(browser: Browser, lang: Lang, scale?: number): Promise<Page> {
  const context = await browser.newContext({ viewport: PHONE, hasTouch: true, isMobile: true, deviceScaleFactor: 2, bypassCSP: true });
  await keepLanguage(context);
  const page = await context.newPage();
  await page.goto(address(lang, "/about/"));
  await page.evaluate(() => document.fonts.ready);
  if (scale !== undefined) {
    await enlargePlayersText(page, scale);
  }
  return page;
}

/** What the page says of the players' table: whether its box and the page scroll, the first column's width, and the width of each line of each name. */
async function playersTable(page: Page) {
  return page.evaluate(() => {
    const box = document.querySelector("[data-scroll-x]") as HTMLElement;
    // A name's lines are found from the rectangles of its text: a name in two lines has rectangles at two heights.
    const linesOf = (name: Element) => {
      const lines = new Map<number, { left: number; right: number }>();
      const walker = document.createTreeWalker(name, NodeFilter.SHOW_TEXT);
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        if ((node.textContent ?? "").trim() === "") {
          continue;
        }
        const range = document.createRange();
        range.selectNodeContents(node);
        for (const rect of range.getClientRects()) {
          const line = lines.get(Math.round(rect.top));
          lines.set(Math.round(rect.top), { left: Math.min(rect.left, line?.left ?? Infinity), right: Math.max(rect.right, line?.right ?? -Infinity) });
        }
      }
      return [...lines.values()].map((line) => line.right - line.left);
    };
    const names = [...box.querySelectorAll("tbody th")];
    const style = getComputedStyle(names[0]);
    return {
      box: { scroll: box.scrollWidth, client: box.clientWidth },
      page: { scroll: document.documentElement.scrollWidth, client: document.documentElement.clientWidth },
      first: (box.querySelector("thead th") as HTMLElement).getBoundingClientRect().width,
      padding: parseFloat(style.paddingLeft) + parseFloat(style.paddingRight),
      names: names.map(linesOf),
    };
  });
}

/**
 * The red of seven pixels across the left edge of a cell of the second column, taken where the cell has no text:
 * the line between the columns is the one that is lighter than the pixels on either side.
 */
async function lineBeside(page: Page, cell: string): Promise<{ before: number; line: number; after: number }> {
  const place = await page.locator(cell).first().evaluate((element) => {
    const rect = element.getBoundingClientRect();
    return { x: Math.floor(rect.left + scrollX), y: rect.top + scrollY + 3 };
  });
  const picture = await page.screenshot({ clip: { x: place.x - 3, y: place.y, width: 7, height: 1 }, fullPage: true });
  const { data, info } = await sharp(picture).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const red = (pixel: number) => data[pixel * info.channels];
  return { before: red(0), line: red(3), after: red(6) };
}

// The table asks for 620 px, and its box is that wide when the window is as wide as the box, its border and the page's margins.
const SWITCH_AT = 620 + 2 + 2 * 48;

/** A drag by real touches, the browser's own input, over `duration` seconds that the events carry themselves. */
async function drag(page: Page, from: [number, number], to: [number, number], duration = 0.24): Promise<void> {
  const touch = await page.context().newCDPSession(page);
  const send = (type: "touchStart" | "touchMove" | "touchEnd", at: [number, number] | null, timestamp: number) =>
    touch.send("Input.dispatchTouchEvent", { type, touchPoints: at === null ? [] : [{ x: at[0], y: at[1], id: 1 }], timestamp });
  const start = Date.now() / 1000;
  await send("touchStart", from, start);
  for (let step = 1; step <= 12; step += 1) {
    await send("touchMove", [from[0] + ((to[0] - from[0]) * step) / 12, from[1] + ((to[1] - from[1]) * step) / 12], start + (duration * step) / 12);
  }
  await send("touchEnd", null, start + duration);
}

for (const lang of langs) {
  const text = dictionaries[lang];
  const about = text.about;
  const url = address(lang, "/about/");
  const box = (page: Page) => page.locator("[data-scroll-x]");
  const scrolled = (page: Page) => box(page).evaluate((element) => element.scrollLeft);

  test.describe(url, () => {
    test.beforeEach(async ({ page }) => {
      await page.goto(url);
      await page.evaluate(() => document.fonts.ready);
    });

    test("has the title, the tagline and four contents chips, linked to the sections", async ({ page, browserName }) => {
      test.skip(browserName === "firefox", "Playwright's Firefox crashes the page when evaluateAll runs through a role locator");
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(about.title);
      await expect(page.locator(".page-tagline")).toHaveText(about.subtitle);
      const chips = page.getByRole("navigation", { name: about.tocLabel }).getByRole("link");
      await expect(chips).toHaveText([about.game.title, about.rules.title, about.players.toc, about.source.title]);
      const hrefs = await chips.evaluateAll((anchors) => anchors.map((anchor) => anchor.getAttribute("href")));
      expect(hrefs).toEqual(["game", "rules", "opponents", "source"].map((id) => address(lang, `/about/#${id}`)));
    });

    for (const [index, id] of ["game", "rules", "opponents", "source"].entries()) {
      test(`the chip for #${id} lands on its section, with its heading in view`, async ({ page }) => {
        await page.getByRole("navigation", { name: about.tocLabel }).getByRole("link").nth(index).click();
        await expectAt(page, url, id);
        // The browser puts the section at the top of the window.
        await expect.poll(() => page.locator(`#${id}`).evaluate((section) => Math.abs(section.getBoundingClientRect().top))).toBeLessThan(2);
        await expect(page.locator(`#${id}-title`)).toBeInViewport({ ratio: 1 });
      });
    }

    test("has its five sections after the title, in order, each named by its heading, and the headings in order", async ({ page }) => {
      const ids = await page.locator("main > section").evaluateAll((sections) => sections.map((section) => section.id));
      expect(ids).toEqual(["", "game", "rules", "opponents", "source", "credits"]);
      const named = [
        ["game", about.game.title],
        ["rules", about.rules.title],
        ["source", about.source.title],
        ["credits", about.credits.title],
      ] as const;
      for (const [id, name] of named) {
        await expect(page.locator(`#${id}`)).toHaveAccessibleName(name);
      }
      // The players' section is named by the region of its table, which carries the heading's name: one region of it, not two.
      await expect(page.getByRole("region", { name: about.players.title })).toHaveCount(1);
      await expect(page.locator("#opponents [data-scroll-x]")).toHaveAccessibleName(about.players.title);
      const headings = await page.locator("main h1, main h2, main h3").evaluateAll((all) => all.map((heading) => ({ level: Number(heading.tagName[1]), text: (heading.textContent ?? "").trim() })));
      const { deal, bidding, play } = about.rules.steps;
      expect(headings).toEqual([
        { level: 1, text: about.title },
        { level: 2, text: about.game.title },
        { level: 2, text: about.rules.title },
        { level: 3, text: deal.title },
        { level: 3, text: bidding.title },
        { level: 3, text: play.title },
        { level: 2, text: about.players.title },
        { level: 2, text: about.source.title },
        { level: 2, text: about.credits.title },
      ]);
    });

    test("tells the game in three paragraphs beside the forehead round, which is a picture that loaded, with no link", async ({ page }) => {
      await expect(page.locator("#game .text p")).toHaveText(about.game.paragraphs);
      const figure = page.locator("#game figure");
      const image = figure.locator("img");
      await expect(image).toHaveAttribute("alt", about.game.alt);
      await expect(image).toHaveAttribute("width", "1920");
      await expect(image).toHaveAttribute("height", "1080");
      await expect(image).toHaveAttribute("loading", "eager");
      expect(await figure.locator("source").evaluateAll((sources) => sources.map((source) => source.getAttribute("type")))).toEqual(["image/avif", "image/webp"]);
      await expect.poll(() => image.evaluate((picture: HTMLImageElement) => picture.complete && picture.naturalWidth)).toBeGreaterThan(0);
      expect(await image.evaluate((picture: HTMLImageElement) => picture.currentSrc)).toContain("desktop-forehead-round");
      await expect(figure.locator("figcaption")).toHaveText(about.game.caption);
      await expect(figure.getByRole("link")).toHaveCount(0);
    });

    test("has three steps in a list, with their numbers hidden from a screen reader", async ({ page }) => {
      const { deal, bidding, play } = about.rules.steps;
      const list = page.locator("#rules ol");
      // Chromium keeps a list's role whatever the CSS says, so the attribute is what is checked: Safari with VoiceOver drops the role
      // of a list that has list-style: none, and the attribute puts it back.
      await expect(list).toHaveAttribute("role", "list");
      await expect(list.getByRole("listitem")).toHaveCount(3);
      await expect(list.getByRole("heading", { level: 3 })).toHaveText([deal.title, bidding.title, play.title]);
      await expect(list.locator("li p")).toHaveText([deal.text, bidding.text, play.text]);
      await expect(list.locator(".number")).toHaveText(["1", "2", "3"]);
      expect(await list.locator(".number").evaluateAll((numbers) => numbers.map((number) => number.getAttribute("aria-hidden")))).toEqual(["true", "true", "true"]);
    });

    test("has the scoring table: its caption, four rows and their values, green for a gain and red for a loss", async ({ page }) => {
      const { score } = about.rules;
      const table = page.getByRole("table", { name: score.caption });
      await expect(table.getByRole("row")).toHaveCount(4);
      const rows = [score.rows.exact, score.rows.missed, score.rows.exactStreak, score.rows.missStreak];
      await expect(table.getByRole("rowheader")).toHaveText(rows.map((row) => row.label));
      await expect(table.getByRole("cell")).toHaveText(rows.map((row) => row.value));
      expect(await table.getByRole("cell").evaluateAll((cells) => cells.map((cell) => getComputedStyle(cell).color))).toEqual([GOOD, BAD, GOOD, BAD]);
      await expect(page.locator("#rules .score .note")).toHaveText(score.note);
    });

    test("links to the engine's rules, in English, with every word of the sentence in place", async ({ page }) => {
      const { detail } = about.rules;
      const sentence = page.locator("#rules .detail");
      // Exactly, so that a space between the words and the link can't go missing.
      expect(await drawnText(sentence)).toBe(detail.before + detail.link + detail.after);
      const link = sentence.getByRole("link", { name: detail.link });
      await expect(link).toHaveAttribute("href", links.rules);
      await expect(link).toHaveAttribute("hreflang", "en");
    });

    test("has seven computer players in a table, in order, in a focusable region named by the heading", async ({ page }) => {
      const { columns, rows } = about.players;
      await expect(box(page)).toHaveCount(1);
      await expect(box(page)).toHaveAttribute("role", "region");
      await expect(box(page)).toHaveAttribute("tabindex", "0");
      await expect(box(page)).toHaveAccessibleName(about.players.title);
      const table = box(page).getByRole("table");
      await expect(table.getByRole("columnheader")).toHaveText([columns.name, columns.how]);
      await expect(table.getByRole("rowheader")).toHaveText(computerPlayers.map((player) => rows[player.id].name));
      await expect(table.locator("tbody td")).toHaveText(computerPlayers.map((player) => rows[player.id].how));
      expect(computerPlayers.reduce((sum, player) => sum + player.players, 0)).toBe(9);
    });

    test("has five repository cards in order, each a link with its licence, and none for Android", async ({ page }) => {
      const cards = page.locator("#source ul > li > a");
      await expect(cards).toHaveCount(5);
      for (const [index, repo] of repos.entries()) {
        const card = cards.nth(index);
        const own = about.source.repos[repo.id];
        await expect(card, repo.id).toHaveAttribute("href", repo.url);
        await expect(card, repo.id).toHaveAttribute("hreflang", "en");
        await expect(card.locator("strong"), repo.id).toHaveText(own.name);
        await expect(card.locator(".licence"), repo.id).toHaveText(repo.licence);
        await expect(card.locator(".text"), repo.id).toHaveText(own.text);
        await expect(card.locator(".name"), repo.id).toHaveText(repo.name);
        // A repository's name is English, on the Romanian page too.
        if (lang === "ro") {
          await expect(card.locator(".name")).toHaveAttribute("lang", "en");
        } else {
          await expect(card.locator(".name")).not.toHaveAttribute("lang");
        }
      }
      await expect(page.locator("#source a[href*='android' i]")).toHaveCount(0);
      expect((await page.locator("#source").textContent()) ?? "").not.toMatch(/android/i);
    });

    test("has the four credits, with three links, and Google's sentence in English", async ({ page }) => {
      const { credits } = about;
      // The row on counting visits is in the page too, shown only where the server says visits are counted.
      const rows = page.locator("#credits dl > div:not([data-analytics-credit])");
      await expect(rows).toHaveCount(4);
      await expect(page.locator("#credits dl > div:not([data-analytics-credit]) > dt")).toHaveText([credits.cards.label, credits.fonts.label, credits.portraits.label, credits.android.label]);
      const sentence = (index: number) => rows.nth(index).locator("dd");
      // Exactly, so that a space between the words and a link can't go missing.
      expect(await drawnText(sentence(0))).toBe(credits.cards.link + credits.cards.after);
      expect(await drawnText(sentence(1))).toBe(credits.fonts.before + credits.fonts.link + credits.fonts.after);
      expect(await drawnText(sentence(2))).toBe(credits.portraits.text);
      expect(await drawnText(sentence(3))).toBe(GOOGLE);
      expect(credits.android.before + credits.android.link + credits.android.after).toBe(GOOGLE);

      const found = page.locator("#credits a");
      // Each link's text, and after it the phrase of its opening a new tab.
      await expect(found).toHaveText([credits.cards.link, credits.fonts.link, credits.android.link].map((link) => `${link} ${text.newTab}`));
      expect(await found.evaluateAll((anchors) => anchors.map((anchor) => anchor.getAttribute("href")))).toEqual([links.credits.cards, links.credits.fonts, links.credits.android]);
      expect(await found.evaluateAll((anchors) => anchors.map((anchor) => anchor.getAttribute("hreflang")))).toEqual(["en", "en", "en"]);

      // The English words are marked on the Romanian page, and the English page marks nothing of its own.
      if (lang === "ro") {
        await expect(page.locator("#credits [lang]:not(.visually-hidden)")).toHaveCount(3);
        await expect(sentence(3)).toHaveAttribute("lang", "en");
        await expect(found.nth(0)).toHaveAttribute("lang", "en");
        await expect(found.nth(1)).toHaveAttribute("lang", "en");
        expect(await sentence(2).evaluate((element) => element.closest("[lang]")?.getAttribute("lang"))).toBe("ro");
      } else {
        await expect(page.locator("#credits [lang]:not(.visually-hidden)")).toHaveCount(0);
      }
      expect(await found.nth(2).evaluate((element) => element.closest("[lang]")?.getAttribute("lang"))).toBe("en");
    });

    test("has no script of its own: the language script, the header's two and the one that counts visits are all it loads", async ({ page }) => {
      const scripts = await page.locator("script").evaluateAll((all) => all.map((script) => ({ src: script.getAttribute("src") ?? "", type: script.getAttribute("type") })));
      expect(scripts.filter((script) => script.type === null)).toHaveLength(1);
      const modules = scripts.filter((script) => script.type === "module").map((script) => script.src);
      expect(modules).toHaveLength(3);
      for (const src of modules) {
        expect(src).toMatch(/\/(Header|LanguageMenu|Base)\.astro_/);
      }
      expect(scripts).toHaveLength(4);
    });

    test("loads with no error and no refused file", async ({ page }) => {
      const errors = watchErrors(page);
      await page.goto(url);
      await page.evaluate(() => document.fonts.ready);
      await page.waitForLoadState("networkidle");
      expect(errors).toEqual([]);
    });
  });

  // Every link of the page, the chips and the cards and the sentences' included, is a 44 px target.
  for (const [name, viewport] of [
    ["wide", WIDE],
    ["phone", PHONE],
  ] as const) {
    test(`${url}: its 13 links are 44 px high, ${name}`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await page.goto(url);
      await page.evaluate(() => document.fonts.ready);
      const heights = await page.locator("main a").evaluateAll((anchors) =>
        anchors.map((anchor) => ({ what: (anchor.textContent ?? "").trim().replace(/\s+/g, " ").slice(0, 30), height: anchor.getBoundingClientRect().height })),
      );
      // Four chips, the rules, three credits and five cards.
      expect(heights).toHaveLength(13);
      expect(heights.filter((link) => link.height < 44)).toEqual([]);
    });
  }

  // The picture is drawn up to 919 px wide, and a sharp screen asks for more pixels than that: the file the browser picks is the
  // smallest that is as wide as the drawn width times the density, or the widest there is.
  test.describe(`${url}, the forehead picture on screens of every density`, () => {
    for (const [width, density] of [
      [1440, 1],
      [768, 2],
      [1024, 2],
      [390, 3],
    ] as const) {
      test(`loads a file as wide as the picture is drawn times ${density}, at ${width} px`, async ({ browser }) => {
        const context = await browser.newContext({ viewport: { width, height: 900 }, deviceScaleFactor: density });
        await keepLanguage(context);
        const page = await context.newPage();
        await page.goto(url);
        const image = page.locator("#game figure img");
        await expect.poll(() => image.evaluate((picture: HTMLImageElement) => picture.complete && picture.naturalWidth)).toBeGreaterThan(0);
        const drawn = await image.evaluate((picture: HTMLImageElement) => ({ width: picture.getBoundingClientRect().width, file: new URL(picture.currentSrc).pathname }));
        // The picture's naturalWidth is in CSS pixels, so the width of the file the browser chose is read from the file.
        const file = await (await page.request.get(drawn.file)).body();
        const fileWidth = (await sharp(file).metadata()).width as number;
        const offered = ((await page.locator("#game figure source").first().getAttribute("srcset")) ?? "").split(",").map((candidate) => Number(candidate.trim().split(/\s+/)[1].replace("w", "")));
        const asked = drawn.width * density;
        console.log(`${url} at ${width} px, ${density}x: drawn ${drawn.width} px, asked ${Math.round(asked)}, file ${fileWidth} px, ${file.length} bytes`);
        expect(Math.max(...offered), "the widest file is the source's own width").toBe(1920);
        expect(fileWidth, drawn.file).toBeGreaterThanOrEqual(Math.min(asked, 1920));
        expect(offered, drawn.file).toContain(fileWidth);
        // And no wider than it has to be: the smallest file that is wide enough.
        expect(fileWidth, drawn.file).toBe(Math.min(...offered.filter((candidate) => candidate >= asked), 1920));
        await context.close();
      });
    }
  });

  // A label beside its sentence must leave the sentence at least 300 px: below that the label goes above it, as on a phone.
  test.describe(`${url}, the credits' label and sentence`, () => {
    for (const width of [320, 390, 601, 667, 717, 718, 768, 1440]) {
      test(`are laid out so that a sentence beside its label is 300 px wide at least, at ${width} px`, async ({ page, browserName }) => {
        test.skip(browserName !== "chromium" && width === 1440, "its numbers are Chromium's layout, to a fraction of a pixel");
        await page.setViewportSize({ width, height: 900 });
        await page.goto(url);
        await page.evaluate(() => document.fonts.ready);
        const rows = await page.evaluate(() => {
          const top = (document.querySelector("#credits") as HTMLElement).getBoundingClientRect().top + scrollY;
          return [...document.querySelectorAll("#credits dl > div:not([data-analytics-credit])")].map((row) => {
            const label = (row.querySelector("dt") as HTMLElement).getBoundingClientRect();
            const sentence = (row.querySelector("dd") as HTMLElement).getBoundingClientRect();
            return { label: { x: label.x, y: label.y + scrollY - top, bottom: label.bottom + scrollY - top }, sentence: { x: sentence.x, y: sentence.y + scrollY - top, width: sentence.width }, height: row.getBoundingClientRect().height };
          });
        });
        expect(rows).toHaveLength(4);
        for (const row of rows) {
          const beside = row.sentence.x > row.label.x + 1;
          if (beside) {
            expect(row.sentence.width, "the sentence beside its label").toBeGreaterThanOrEqual(300);
          } else {
            expect(row.sentence.y, "the sentence under its label").toBeGreaterThanOrEqual(row.label.bottom - 0.5);
          }
        }
        if (width === 601 || width === 667) {
          expect(rows.every((row) => row.sentence.x === row.label.x), "the label is above its sentence").toBe(true);
        }
        if (width === 1440) {
          // As it was before the label could fold at the box's width: the label at 201 px, the sentence at 463 px and 776 px wide, and the rows' places.
          expect(rows.map((row) => [row.label.x, row.sentence.x, Math.round(row.sentence.width)])).toEqual(Array(4).fill([201, 463, 776]));
          const near = (value: number, expected: number) => Math.abs(value - expected) < 0.3;
          rows.forEach((row, index) => {
            expect(near(row.label.y, [152.9, 209.1, 265.4, 321.6][index]), `label ${index + 1} at ${row.label.y}`).toBe(true);
            expect(near(row.sentence.y, [149.9, 206.1, 262.4, 318.6][index]), `sentence ${index + 1} at ${row.sentence.y}`).toBe(true);
            expect(near(row.height, [55.3, 56.3, 56.3, 79.5][index]), `row ${index + 1} is ${row.height} high`).toBe(true);
          });
        }
      });
    }
  });

  test.describe(`${url}, the footer's and Home's Rules links and the language menu`, () => {
    test("the footer's Rules link lands on #rules, with its heading in view", async ({ page }) => {
      await page.goto(address(lang, "/downloads/"));
      await page.locator(".site-footer").getByRole("link", { name: text.footer.rules }).click();
      await expectAt(page, url, "rules");
      await expect(page.locator("#rules-title")).toBeInViewport({ ratio: 1 });
    });

    test("Home's \"The full rules\" lands on #rules, with its heading in view", async ({ page }) => {
      await page.goto(address(lang, "/"));
      await page.getByRole("link", { name: text.home.fullRules }).click();
      await expectAt(page, url, "rules");
      await expect(page.locator("#rules-title")).toBeInViewport({ ratio: 1 });
    });

    test(`the language menu goes from ${url}#rules to the ${other(lang)} page's #rules`, async ({ page }) => {
      await page.goto(`${url}#rules`);
      await expect(page.locator("#rules-title")).toBeInViewport({ ratio: 1 });
      await page.locator(".lang-button:not([hidden])").click();
      await page.locator("#lang-list").getByRole("link", { name: text.languages[other(lang)] }).click();
      await expectAt(page, address(other(lang), "/about/"), "rules");
      await expect(page.locator("html")).toHaveAttribute("lang", other(lang));
      await expect(page.locator("#rules-title")).toBeInViewport({ ratio: 1 });
    });
  });

  const { rows, columns } = about.players;
  const inLines = computerPlayers.map((player) => (player.nameInTwoLines ? 2 : 1));
  const grouped = rows.reckonerOthers.name;

  test.describe(`${url}, the players' table fits its box`, () => {
    for (const width of [390, 360, 320]) {
      test(`at ${width} px nothing scrolls, the grouped name is in two lines and the others in one, and the first column is as wide as the longest name needs`, async ({ page }) => {
        await page.setViewportSize({ width, height: 844 });
        await page.goto(url);
        await page.evaluate(() => document.fonts.ready);
        const facts = await playersTable(page);
        expect(facts.box.scroll).toBeLessThanOrEqual(facts.box.client);
        expect(facts.page.scroll).toBeLessThanOrEqual(facts.page.client);
        expect(facts.names.map((lines) => lines.length)).toEqual(inLines);
        // The first column is its longest line of text and its padding, and no wider, measured from the texts themselves.
        expect(Math.abs(facts.first - (Math.max(...facts.names.flat()) + facts.padding))).toBeLessThan(1.5);
        expect(facts.first).toBeLessThan(284);
        // A screen reader hears the grouped name once, whole, in order.
        expect(await box(page).locator("tbody th").last().textContent()).toBe(grouped);
        await expect(box(page).getByRole("rowheader", { name: grouped })).toHaveCount(1);
      });
    }

    test("is the mock-up's at 1440 px: a first column of 284 px, every name in one line, nothing scrolls, and Tab reaches the box", async ({ page, browserName }) => {
      test.skip(browserName === "webkit", "WebKit lays the first column out 0.016 px wider than 284");
      await page.goto(url);
      await page.evaluate(() => document.fonts.ready);
      const facts = await playersTable(page);
      expect(facts.box.scroll).toBeLessThanOrEqual(facts.box.client);
      expect(facts.first).toBe(284);
      expect(facts.names.map((lines) => lines.length)).toEqual(inLines.map(() => 1));
      await page.getByRole("link", { name: about.rules.detail.link }).focus();
      await page.keyboard.press("Tab");
      await expect(box(page)).toBeFocused();
    });

    for (const [name, width, tight] of [
      ["just below", SWITCH_AT - 1, true],
      ["at", SWITCH_AT, false],
    ] as const) {
      test(`switches between the two layouts where the box is 620 px wide, and nothing scrolls ${name} ${SWITCH_AT} px`, async ({ page }) => {
        await page.setViewportSize({ width, height: 900 });
        await page.goto(url);
        await page.evaluate(() => document.fonts.ready);
        const facts = await playersTable(page);
        expect(facts.box.scroll).toBeLessThanOrEqual(facts.box.client);
        expect(facts.page.scroll).toBeLessThanOrEqual(facts.page.client);
        expect(facts.names.map((lines) => lines.length)).toEqual(tight ? inLines : inLines.map(() => 1));
        if (tight) {
          expect(facts.first).toBeLessThan(284);
        } else {
          expect(facts.first).toBe(284);
        }
      });
    }

    for (const [name, viewport] of [
      ["390", PHONE],
      ["1440", WIDE],
    ] as const) {
      test(`has a thin line between the columns, in the header and in a row, at ${name} px`, async ({ page, browserName }) => {
        test.skip(browserName !== "chromium", "the line is sampled at a whole pixel, where Firefox and WebKit lay the column at a fraction of one");
        await page.setViewportSize(viewport);
        await page.goto(url);
        await page.evaluate(() => document.fonts.ready);
        for (const cell of ["[data-scroll-x] thead th:nth-child(2)", "[data-scroll-x] tbody tr:nth-child(2) td"]) {
          const pixels = await lineBeside(page, cell);
          expect(pixels.line - pixels.before, cell).toBeGreaterThanOrEqual(15);
          expect(pixels.line - pixels.after, cell).toBeGreaterThanOrEqual(15);
        }
      });
    }

    test("keeps the headers of its columns", async ({ page }) => {
      await page.goto(url);
      await expect(box(page).getByRole("columnheader")).toHaveText([columns.name, columns.how]);
    });
  });

  // The box scrolls when a visitor has enlarged the text, which is emulated here by a style that sets the table's text to
  // twice its size.
  test.describe(`${url}, the players' table with the text enlarged twice`, () => {
    test("scrolls in its box and the page does not; Tab reaches it, the arrow keys scroll it, and Shift+Tab leaves it", async ({ browser }) => {
      const page = await phone(browser, lang, 2);
      const facts = await playersTable(page);
      expect(facts.box.scroll).toBeGreaterThan(facts.box.client + 40);
      expect(facts.page.scroll).toBeLessThanOrEqual(facts.page.client);

      const rulesLink = page.getByRole("link", { name: about.rules.detail.link });
      await rulesLink.focus();
      await page.keyboard.press("Tab");
      await expect(box(page)).toBeFocused();
      expect(await scrolled(page)).toBe(0);
      await page.keyboard.press("ArrowRight");
      await expect.poll(() => scrolled(page)).toBeGreaterThan(0);
      await page.keyboard.press("Shift+Tab");
      await expect(rulesLink).toBeFocused();
      await page.context().close();
    });

    // Real touches, the browser's own input: a made-up event would not tell a pan of the box from a scroll of the page.
    test("a sideways drag of a finger moves the table and leaves the page still", async ({ browser, browserName }) => {
      test.skip(browserName !== "chromium", "a touch is sent through Chromium's protocol");
      const page = await phone(browser, lang, 2);
      const range = (await playersTable(page)).box;
      await page.evaluate(() => scrollTo(0, (document.querySelector("[data-scroll-x]") as HTMLElement).getBoundingClientRect().top + scrollY - 200));
      await expect.poll(() => box(page).evaluate((element) => Math.round(element.getBoundingClientRect().top))).toBe(200);
      const before = await page.evaluate(() => scrollY);
      await drag(page, [330, 330], [60, 330]);
      // The drag is longer than the table's room to scroll, so it ends at the end.
      await expect.poll(() => scrolled(page)).toBeGreaterThan((range.scroll - range.client) / 2);
      const after = await page.evaluate(() => ({ y: scrollY, x: document.documentElement.scrollLeft, visualX: visualViewport!.offsetLeft, scale: visualViewport!.scale }));
      expect(after).toEqual({ y: before, x: 0, visualX: 0, scale: 1 });
      await page.context().close();
    });

    test("an up-and-down drag that begins on the table scrolls the page, and moves the table not at all", async ({ browser, browserName }) => {
      test.skip(browserName !== "chromium", "a touch is sent through Chromium's protocol");
      const page = await phone(browser, lang, 2);
      await page.evaluate(() => scrollTo(0, (document.querySelector("[data-scroll-x]") as HTMLElement).getBoundingClientRect().top + scrollY - 200));
      await expect.poll(() => box(page).evaluate((element) => Math.round(element.getBoundingClientRect().top))).toBe(200);
      const before = await page.evaluate(() => scrollY);
      await drag(page, [200, 450], [204, 150]);
      await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(before + 100);
      expect(await scrolled(page)).toBe(0);
      await page.context().close();
    });

    test("works with no script: the chips land on their sections, the table fits, and with the text enlarged it scrolls and takes the focus", async ({ browser }) => {
      const context = await browser.newContext({ javaScriptEnabled: false, viewport: PHONE });
      const quiet = await context.newPage();
      await quiet.goto(url);
      await quiet.getByRole("navigation", { name: about.tocLabel }).getByRole("link").nth(1).click();
      await expectAt(quiet, url, "rules");
      await expect(quiet.locator("#rules-title")).toBeInViewport({ ratio: 1 });
      const fits = await box(quiet).evaluate((element) => ({ scroll: element.scrollWidth, client: element.clientWidth }));
      expect(fits.scroll).toBeLessThanOrEqual(fits.client);
      await context.close();

      // A page that runs no script can't be given a style once it is open: the stylesheets get it as they load.
      const enlarged = await browser.newContext({ javaScriptEnabled: false, viewport: PHONE });
      await enlargePlayersTextBeforeLoad(enlarged, 2);
      const big = await enlarged.newPage();
      await big.goto(url);
      const facts = await box(big).evaluate((element) => ({ scroll: element.scrollWidth, client: element.clientWidth }));
      expect(facts.scroll).toBeGreaterThan(facts.client + 40);
      await big.getByRole("link", { name: about.rules.detail.link }).focus();
      await big.keyboard.press("Tab");
      await expect(box(big)).toBeFocused();
      await big.keyboard.press("ArrowRight");
      await expect.poll(() => scrolled(big)).toBeGreaterThan(0);
      await enlarged.close();
    });
  });
}
