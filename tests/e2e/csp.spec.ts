import { META_CSP } from "../../src/data/csp";
import { en } from "../../src/i18n/en";
import { ro } from "../../src/i18n/ro";
import { tags } from "../../tools/check_links.mjs";
import { expectInlineCodeRefused } from "./support/csp";
import { address, answerOutsiders, everyPage, expect, langs, test } from "./support/site";

// The preview server sends no header, so what a page says in its own <meta> is the only policy these pages have.
for (const { url } of everyPage) {
  test(`${url} says its policy and its referrer policy before anything it loads`, async ({ request }) => {
    const pageTags = tags(await (await request.get(url)).text());
    const policy = pageTags.findIndex((tag) => tag.name === "meta" && tag.attributes.get("http-equiv") === "Content-Security-Policy");
    const referrer = pageTags.findIndex((tag) => tag.name === "meta" && tag.attributes.get("name") === "referrer");
    expect(policy, "the policy <meta>").toBeGreaterThan(-1);
    expect(referrer, "the referrer <meta>").toBeGreaterThan(-1);
    expect(pageTags[policy].attributes.get("content")).toBe(META_CSP);
    expect(pageTags[referrer].attributes.get("content")).toBe("no-referrer");
    const loads = pageTags.findIndex((tag) => ["script", "link", "style"].includes(tag.name));
    expect(loads, "something that loads").toBeGreaterThan(-1);
    expect(policy).toBeLessThan(loads);
    expect(referrer).toBeLessThan(loads);
  });

  test(`${url} refuses an inline script, an inline style and a style attribute`, async ({ page }) => {
    await page.goto(url);
    await expectInlineCodeRefused(page);
  });
}

for (const lang of langs) {
  const text = { en, ro }[lang];

  test(`${address(lang, "/")}: a click on Play Online sends no referrer`, async ({ page, context, baseURL }) => {
    await answerOutsiders(context, baseURL);
    const asked: { url: string; headers: Record<string, string> }[] = [];
    // Tried before the route that answers outsiders, which it hands each request on to.
    await context.route(
      (url) => url.hostname === "whist.akdscloud.eu",
      async (route) => {
        asked.push({ url: route.request().url(), headers: await route.request().allHeaders() });
        await route.fallback();
      },
    );
    await page.goto(address(lang, "/"));
    for (const link of [page.locator(".nav-links").getByRole("link", { name: text.header.play }), page.locator("section.hero").getByRole("link", { name: text.home.playOnline })]) {
      asked.length = 0;
      const [popup] = await Promise.all([context.waitForEvent("page"), link.click()]);
      await expect(popup).toHaveURL("https://whist.akdscloud.eu/");
      expect(asked.map((request) => request.url)).toEqual(["https://whist.akdscloud.eu/"]);
      expect(asked[0].headers.referer, "the Referer header").toBeUndefined();
      expect(asked[0].headers["user-agent"], "the headers are the whole request's").toBeDefined();
      await popup.close();
    }
  });
}
