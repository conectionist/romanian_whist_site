import { everyPage, expect, langs, notFound, pages, address, test, watchErrors } from "./support/site";

const titles = {
  ro: { home: "Whist", downloads: "Descărcări · Whist", screenshots: "Imagini · Whist", about: "Despre · Whist", notFound: "Pagină negăsită · Whist" },
  en: {
    home: "Romanian Whist",
    downloads: "Downloads · Romanian Whist",
    screenshots: "Screenshots · Romanian Whist",
    about: "About · Romanian Whist",
    notFound: "Page not found · Romanian Whist",
  },
};

const headings = {
  ro: { home: "Whist", downloads: "Joacă cum vrei.", screenshots: "Vezi jocul în acțiune.", about: "Despre joc", notFound: "Cartea asta nu e în pachet." },
  en: { home: "Romanian Whist", downloads: "Play your way.", screenshots: "See it in play.", about: "About the game", notFound: "This card isn't in the deck." },
};

for (const { lang, id, url } of everyPage) {
  test(`${url} loads in its language with nothing refused`, async ({ page }) => {
    // A missing address is answered with status 404, which the browser logs as an error of its own.
    const expected = id === "notFound" && lang === "ro" ? 404 : 200;
    const errors = watchErrors(page, { missingPage: expected === 404 });
    const response = await page.goto(url);
    await page.evaluate(() => document.fonts.ready);
    expect(response?.status()).toBe(expected);
    expect(errors).toEqual([]);

    await expect(page.locator("html")).toHaveAttribute("lang", lang);
    await expect(page).toHaveTitle(titles[lang][id]);
    await expect(page.locator("h1")).toHaveCount(1);
    await expect(page.locator("h1")).toHaveText(headings[lang][id]);
    expect((await page.locator('meta[name="description"]').getAttribute("content"))?.length).toBeGreaterThan(20);
    await expect(page.locator("main#main")).toHaveCount(1);
  });
}

for (const lang of langs) {
  for (const { id, path } of pages) {
    test(`${address(lang, path)} names itself and its twin`, async ({ page }) => {
      await page.goto(address(lang, path));
      const origin = new URL(await page.locator('link[rel="canonical"]').getAttribute("href") ?? "").origin;
      const href = (hreflang: string) => page.locator(`link[rel="alternate"][hreflang="${hreflang}"]`).getAttribute("href");

      expect(await page.locator('link[rel="canonical"]').getAttribute("href"), id).toBe(origin + address(lang, path));
      expect(await href("ro")).toBe(origin + address("ro", path));
      expect(await href("en")).toBe(origin + address("en", path));
      expect(await href("x-default")).toBe(origin + address("en", path));
      await expect(page.locator('meta[name="robots"]')).toHaveCount(0);
    });
  }

  test(`the ${lang} 404 page is noindex and names no twin`, async ({ page }) => {
    await page.goto(notFound[lang]);
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
    await expect(page.locator('link[rel="alternate"]')).toHaveCount(0);
    await expect(page.locator('link[rel="canonical"]')).toHaveCount(0);
    await expect(page.getByRole("main").getByRole("link")).toHaveAttribute("href", address(lang, "/"));
  });
}

test("the sitemap pairs the languages and leaves the 404 pages out", async ({ request }) => {
  const index = await request.get("/sitemap-index.xml");
  expect(index.status()).toBe(200);
  const sitemap = await (await request.get("/sitemap-0.xml")).text();
  expect(sitemap.match(/<url>/g)).toHaveLength(8);
  expect(sitemap).not.toContain("404");
  expect(sitemap.match(/hreflang="en"/g)).toHaveLength(8);
  expect(sitemap.match(/hreflang="ro"/g)).toHaveLength(8);
});

// The Latin Extended files hold ă, ș and ț: Alegreya Sans's for every Romanian header, and
// Playfair Display's only for a title that has such a letter.
for (const [url, files] of [
  ["/en/", ["playfair-display-latin-700", "alegreya-sans-latin-400"]],
  ["/en/downloads/", ["playfair-display-latin-700", "alegreya-sans-latin-400"]],
  ["/", ["playfair-display-latin-700", "alegreya-sans-latin-400", "alegreya-sans-latin-ext-400"]],
  ["/about/", ["playfair-display-latin-700", "alegreya-sans-latin-400", "alegreya-sans-latin-ext-400"]],
  ["/downloads/", ["playfair-display-latin-700", "playfair-display-latin-ext-700", "alegreya-sans-latin-400", "alegreya-sans-latin-ext-400"]],
  ["/screenshots/", ["playfair-display-latin-700", "playfair-display-latin-ext-700", "alegreya-sans-latin-400", "alegreya-sans-latin-ext-400"]],
] as const) {
  test(`${url} preloads the fonts its first screen uses, and no other`, async ({ page }) => {
    await page.goto(url);
    const preloaded = await page.locator('link[rel="preload"][as="font"]').evaluateAll((links) => links.map((link) => link.getAttribute("href") ?? ""));
    expect(preloaded.map((href) => href.replace(/^.*\/(.+)-normal\.[^.]+\.woff2$/, "$1"))).toEqual([...files]);
  });
}
