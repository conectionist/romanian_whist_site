import { test as base, expect, type BrowserContext, type Page } from "@playwright/test";

export type Lang = "ro" | "en";
export const langs: readonly Lang[] = ["ro", "en"];

export const pages = [
  { id: "home", path: "/" },
  { id: "downloads", path: "/downloads/" },
  { id: "screenshots", path: "/screenshots/" },
  { id: "about", path: "/about/" },
] as const;

export type PageId = (typeof pages)[number]["id"];

/** The address of a page in a language, and of each language's 404 page as a server answers with it. */
export function address(lang: Lang, path: string): string {
  return lang === "en" ? `/en${path}` : path;
}

/** The game as a page of each language links to it: the language goes in the address, since the game is another origin. */
export const gameAddress = { ro: "https://online.ewhist.ro/?lang=ro", en: "https://online.ewhist.ro/?lang=en" } as const;
export const gameHost = "online.ewhist.ro";

export const notFound = { ro: "/no-such-page/", en: "/en/404/" } as const;

/** Every page of the site, the two 404 pages included. */
export const everyPage = langs.flatMap((lang) => [
  ...pages.map((page) => ({ lang, id: page.id as PageId | "notFound", url: address(lang, page.path) })),
  { lang, id: "notFound" as const, url: notFound[lang] },
]);

/**
 * Answers every request to a place other than the site, so that no test asks the game or GitHub for anything.
 * The site is where `baseURL` points, which is not the same place when the tests run against the image.
 */
export async function answerOutsiders(context: BrowserContext, baseURL: string | undefined): Promise<void> {
  if (!baseURL) {
    throw new Error("The site's address is not set: the configuration has no baseURL.");
  }
  const site = new URL(baseURL).origin;
  await context.route(
    (url) => url.origin !== site,
    (route) => route.fulfill({ contentType: "text/html", body: "<!doctype html><title>outside</title>" }),
  );
}

/** The settings of visit statistics, at the root or under a base path. */
export const SETTINGS_URLS = "**/analytics.json";

// The image may be set to a real Rybbit, so each context is told that no visit is counted. A route that a test adds
// later wins over this one.
async function countNothing(context: BrowserContext): Promise<void> {
  await context.route(SETTINGS_URLS, (route) => route.fulfill({ contentType: "application/json", headers: { "x-answered-by": "the tests" }, body: "null" }));
}

export const PICK_KEY = "whist-site-lang";
export const VISIT_KEY = "whist-site-visit";

/** Stores the pick of each page's own language before the page's scripts run, so the language script never moves it. */
export async function keepLanguage(target: Pick<Page, "addInitScript">): Promise<void> {
  await target.addInitScript(
    ({ key, english }) => {
      try {
        localStorage.setItem(key, location.pathname.startsWith(english) ? "en" : "ro");
      } catch {
        // A page with no storage is never moved either.
      }
    },
    { key: PICK_KEY, english: "/en/" },
  );
}

/**
 * What a page complained of while it loaded: console errors, which include refusals by the
 * content-security-policy, and every file that was answered with an error. With `missingPage`,
 * the page itself is expected to be answered with 404, and only that one answer is let through.
 */
export function watchErrors(page: Page, { missingPage = false } = {}): string[] {
  const errors: string[] = [];
  // WebKit reports the error before the frame has its new address, so the answers to the page's own request are kept too.
  const documents = new Set<string>();
  const isDocument = (url: string) => missingPage && (url === page.mainFrame().url() || documents.has(url));
  page.on("console", (message) => {
    if (message.type() === "error" && !(isDocument(message.location().url) && message.text().includes("404"))) {
      errors.push(message.text());
    }
  });
  page.on("response", (response) => {
    const document = response.request().isNavigationRequest() && response.request().frame() === page.mainFrame();
    if (document) {
      documents.add(response.url());
    }
    if (response.status() >= 400 && !(document && missingPage && response.status() === 404)) {
      errors.push(`${response.url()} answered ${response.status()}`);
    }
  });
  page.on("pageerror", (error) => errors.push(String(error)));
  page.on("requestfailed", (request) => errors.push(`${request.url()} failed: ${request.failure()?.errorText}`));
  return errors;
}

export const test = base.extend({
  // Every context of a test, the ones it makes itself included.
  browser: [
    async ({ browser }, use) => {
      const newContext = browser.newContext.bind(browser);
      browser.newContext = async (options) => {
        const context = await newContext(options);
        await countNothing(context);
        return context;
      };
      await use(browser);
      browser.newContext = newContext;
    },
    { scope: "worker" },
  ],
  context: async ({ context }, use) => {
    await keepLanguage(context);
    await use(context);
  },
});

export { expect };
