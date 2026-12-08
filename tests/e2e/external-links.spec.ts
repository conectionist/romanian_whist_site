import { en } from "../../src/i18n/en";
import { ro } from "../../src/i18n/ro";
import { address, answerOutsiders, everyPage, expect, gameAddress, gameHost, langs, test } from "./support/site";

const dictionaries = { en, ro };
const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// The links of each page that leave the site and download no file: the header's and footer's, and the page's own.
const AWAY = { home: 11, downloads: 12, screenshots: 9, about: 18, notFound: 9 } as const;
// The download links of the Downloads page: a file's button and each row of its list, for every system.
const DOWNLOADS = 11;
// The links to the game: the header's two (the bar's and the phone menu's) and the footer's, and Home's two and Downloads' one.
const GAME_LINKS = { home: 5, downloads: 4, screenshots: 3, about: 3, notFound: 3 } as const;

for (const { lang, id, url } of everyPage) {
  test(`${url}: every link to the game is its address in the page's language`, async ({ page }) => {
    await page.goto(url);
    const hrefs = await page.locator(`a[href*="${gameHost}"]`).evaluateAll((anchors) => anchors.map((anchor) => anchor.getAttribute("href")));
    expect(hrefs).toEqual(Array(GAME_LINKS[id]).fill(gameAddress[lang]));
  });
}

for (const { lang, id, url } of everyPage) {
  const phrase = dictionaries[lang].newTab;

  test(`${url}: every link that leaves the site opens a new tab and says so, and no other link has a target`, async ({ page }) => {
    await page.goto(url);
    const links = await page.locator("a[href]").evaluateAll((anchors) =>
      anchors.map((anchor) => ({
        href: (anchor as HTMLAnchorElement).href,
        leaves: new URL((anchor as HTMLAnchorElement).href).origin !== location.origin,
        download: anchor.hasAttribute("data-file"),
        target: anchor.getAttribute("target"),
        rel: anchor.getAttribute("rel"),
        text: (anchor.textContent ?? "").replace(/\s+/g, " ").trim(),
        visible: anchor.getClientRects().length > 0,
      })),
    );
    const away = links.map((link, index) => ({ ...link, index })).filter((link) => link.leaves && !link.download);
    expect(away, "the links that leave the site").toHaveLength(AWAY[id]);
    for (const link of away) {
      expect(link.target, link.href).toBe("_blank");
      expect((link.rel ?? "").split(/\s+/), link.href).toContain("noopener");
      // The space before the phrase is there, so that it is read as a word of its own.
      expect(link.text.endsWith(` ${phrase}`), `${link.href}: ${link.text}`).toBe(true);
    }
    // A link in a menu that is shut has no accessible name to read, so only the links in view are asked for theirs.
    for (const link of away.filter((candidate) => candidate.visible)) {
      await expect(page.locator("a[href]").nth(link.index), link.href).toHaveAccessibleName(new RegExp(`${escape(phrase)}$`));
    }
    expect(links.filter((link) => !(link.leaves && !link.download) && link.target !== null).map((link) => link.href), "links with a target that stay in the site or download").toEqual([]);
    expect(links.filter((link) => link.download)).toHaveLength(id === "downloads" ? DOWNLOADS : 0);
    expect(links.filter((link) => link.download && (link.target !== null || link.text.includes(phrase)))).toEqual([]);
  });
}

for (const lang of langs) {
  const text = dictionaries[lang];

  test.describe(address(lang, "/"), () => {
    test("a real click on Play Online and on the footer's first repository opens a new tab with no opener, and the page stays", async ({ page, context, baseURL }) => {
      await answerOutsiders(context, baseURL);
      await page.goto(address(lang, "/"));
      const before = page.url();
      const header = page.locator(".nav-links").getByRole("link", { name: text.header.play });
      const engine = page.locator(".site-footer").getByRole("link", { name: text.footer.engine });
      for (const [link, opened] of [
        [header, gameAddress[lang]],
        [engine, "https://github.com/conectionist/romanian_whist_engine"],
      ] as const) {
        const [popup] = await Promise.all([context.waitForEvent("page"), link.click()]);
        await expect(popup).toHaveURL(opened);
        // Chromium gives a target="_blank" tab no opener with or without rel="noopener": this is what the browser does,
        // not a check of the attribute.
        expect(await popup.evaluate(() => window.opener === null)).toBe(true);
        expect(page.url()).toBe(before);
        await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
        await popup.close();
      }
      expect(context.pages()).toHaveLength(1);
    });
  });

  test.describe(address(lang, "/about/"), () => {
    // The phrase is the page's language wherever it is, inside the English words of the repository cards and of the credits, and inside Google's sentence.
    test("says it opens a new tab in the page's language, inside the English names, links and sentence too", async ({ page }) => {
      await page.goto(address(lang, "/about/"));
      const phrases = await page.locator("a[target='_blank'] .visually-hidden").evaluateAll((spans) =>
        spans.map((span) => ({
          text: span.textContent,
          language: span.closest("[lang]")?.getAttribute("lang"),
          own: span.getAttribute("lang"),
          inside: [span.closest("#source") ? "cards" : span.closest("#credits") ? "credits" : span.closest("#rules") ? "rules" : "page", span.closest("dd[lang]") ? "english sentence" : ""].join(" ").trim(),
          size: Math.max(span.getBoundingClientRect().width, span.getBoundingClientRect().height),
        })),
      );
      expect(phrases).toHaveLength(18);
      for (const phrase of phrases) {
        expect(phrase.text, phrase.inside).toBe(` ${text.newTab}`);
        expect([phrase.language, phrase.own], phrase.inside).toEqual([lang, lang]);
        // Hidden from sight: it is as small as a pixel.
        expect(phrase.size, phrase.inside).toBeLessThanOrEqual(1);
      }
      expect(phrases.filter((phrase) => phrase.inside === "cards")).toHaveLength(5);
      expect(phrases.filter((phrase) => phrase.inside === "credits" || phrase.inside === "credits english sentence")).toHaveLength(3);
      expect(phrases.filter((phrase) => phrase.inside === "credits english sentence")).toHaveLength(lang === "ro" ? 1 : 0);

      // The words that are another language's keep their own, around it.
      if (lang === "ro") {
        await expect(page.locator("#source .name").first()).toHaveAttribute("lang", "en");
        await expect(page.locator("#credits dd a[lang='en']")).toHaveCount(2);
        await expect(page.locator("#credits dd[lang='en'] a .visually-hidden")).toHaveAttribute("lang", "ro");
      }
    });
  });
}
