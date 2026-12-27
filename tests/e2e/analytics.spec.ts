import type { APIRequestContext, BrowserContext, Page } from "@playwright/test";
import { en } from "../../src/i18n/en";
import { ro } from "../../src/i18n/ro";
import { readSettings } from "../../src/scripts/analytics-settings";
import { REFERRER_KEY } from "../../src/scripts/referrer";
import { address, answerOutsiders, expect, langs, SETTINGS_URLS, test } from "./support/site";

// Rybbit and the server's /analytics.json are stand-ins, answered by the test: no test asks a real Rybbit for anything.
const ORIGIN = "https://rybbit.example.org";
const SETTINGS = { siteId: "ci-site", scriptUrl: `${ORIGIN}/api/script.js` };
const HOST = "rybbit.example.org";
const SEARCH = "http://search.example/";

// What matters here of what Rybbit's script does: it reads its tag and the referrer, and sends the visit to the address beside it.
const COUNTS = `
  const tag = document.currentScript;
  window.__counted = { siteId: tag.getAttribute("data-site-id"), referrer: document.referrer };
  fetch(tag.src.replace(/script\\.js$/, "track"), { method: "POST", mode: "no-cors", body: "{}" });
`;

type Rybbit = "up" | "refused" | "silent" | "failing" | "throwing";

declare global {
  interface Window {
    __counted?: { siteId: string; referrer: string };
    __addedWhile: string[];
    __tagsAtLoad?: number;
    __show(): void;
  }
}

/** Answers for a Rybbit, and returns the paths it was asked for. */
async function standIn(context: BrowserContext, rybbit: Rybbit = "up"): Promise<string[]> {
  const asked: string[] = [];
  await context.route(`${ORIGIN}/**`, async (route) => {
    asked.push(new URL(route.request().url()).pathname);
    if (rybbit === "refused") {
      await route.abort("connectionrefused");
    } else if (rybbit === "failing") {
      await route.fulfill({ status: 500, body: "" });
    } else if (rybbit !== "silent") {
      await route.fulfill({ contentType: "text/javascript", body: rybbit === "up" ? COUNTS : 'throw new Error("stand-in")' });
    }
  });
  return asked;
}

/** Stands for the server in front, whose /analytics.json says `said`, and for the Rybbit it names. */
async function deploy(context: BrowserContext, baseURL: string | undefined, { said = SETTINGS as unknown, rybbit = "up" as Rybbit } = {}): Promise<string[]> {
  await answerOutsiders(context, baseURL);
  await context.route(
    (url) => url.pathname.endsWith("/analytics.json"),
    (route) => route.fulfill({ contentType: "application/json", body: JSON.stringify(said) }),
  );
  return standIn(context, rybbit);
}

/**
 * A preview sends no policy, and an image allows only the Rybbit it was given. Where the server in front would
 * refuse the stand-in's script, there is nothing to try.
 */
async function skipWhereRefused(request: APIRequestContext): Promise<void> {
  const policy = (await request.get("/")).headers()["content-security-policy"];
  const said = readSettings(await (await request.get("/analytics.json")).json());
  test.skip(policy !== undefined && !said?.scriptUrl.startsWith(`${ORIGIN}/`), "the server in front refuses the stand-in Rybbit");
}

/** What the page says, of every kind, and what it throws. */
function watchConsole(page: Page) {
  const said: { type: string; text: string }[] = [];
  page.on("console", (message) => said.push({ type: message.type(), text: message.text() }));
  page.on("pageerror", (error) => said.push({ type: "pageerror", text: String(error) }));
  // A browser warns of things of its own too, so only the site's warnings of analytics count.
  const ours = (message: { type: string; text: string }) => message.type === "warning" && message.text.startsWith("Analytics is off");
  return { said, warnings: () => said.filter(ours).map((message) => message.text) };
}

const tag = (page: Page) => page.locator("script[data-site-id]");
const credit = (page: Page) => page.locator("#credits [data-analytics-credit]");

const loadEnd = (page: Page) => page.evaluate(() => (performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming).loadEventEnd);

/** Downloads' system switch, which is the page's own script's. */
async function expectSwitchToWork(page: Page): Promise<void> {
  const desktop = page.locator('li[data-client="desktop"]');
  await desktop.getByRole("button", { name: "macOS", exact: true }).click();
  await expect(desktop.locator(".download:visible")).toHaveAttribute("data-panel", "macos");
}

test.describe("with analytics off", () => {
  for (const lang of langs) {
    for (const path of ["/", "/about/"]) {
      test(`${address(lang, path)}: adds no script, asks nobody else for anything and says nothing`, async ({ page, context, baseURL }) => {
        await deploy(context, baseURL, { said: null });
        const { said } = watchConsole(page);
        const elsewhere: string[] = [];
        context.on("request", (request) => {
          if (new URL(request.url()).origin !== new URL(baseURL!).origin) {
            elsewhere.push(request.url());
          }
        });
        const answered = page.waitForResponse((response) => response.url().endsWith("/analytics.json"));
        await page.goto(address(lang, path));
        await answered;
        await page.waitForLoadState("networkidle");

        await expect(tag(page)).toHaveCount(0);
        await expect(credit(page)).toHaveCount(path === "/about/" ? 1 : 0);
        await expect(credit(page)).toBeHidden();
        expect(elsewhere).toEqual([]);
        expect(said).toEqual([]);
      });
    }
  }

  test("removes a kept referrer all the same, and leaves the page's own", async ({ page, context, baseURL }) => {
    await deploy(context, baseURL, { said: null });
    await page.addInitScript(
      ({ key, referrer }) => {
        sessionStorage.setItem(key, referrer);
      },
      { key: REFERRER_KEY, referrer: SEARCH },
    );
    await page.goto("/");
    await expect.poll(() => page.evaluate((key) => sessionStorage.getItem(key), REFERRER_KEY)).toBeNull();
    expect(await page.evaluate(() => document.referrer)).toBe("");
  });
});

test("a page prepared ahead of a visit asks for nothing until it is shown, and keeps the referrer", async ({ browser, baseURL, request }) => {
  await skipWhereRefused(request);
  const context = await browser.newContext({ timezoneId: "America/New_York", baseURL });
  const asked = await deploy(context, baseURL);
  const settings: string[] = [];
  context.on("request", (sent) => {
    if (sent.url().endsWith("/analytics.json")) {
      settings.push(sent.url());
    }
  });
  await context.addInitScript(() => {
    let prerendering = true;
    Object.defineProperty(document, "prerendering", { configurable: true, get: () => prerendering });
    window.__show = () => {
      prerendering = false;
      document.dispatchEvent(new Event("prerenderingchange"));
    };
  });
  const page = await context.newPage();
  // Moved to the other language's page, which keeps the referrer for the visit.
  await page.goto("/", { referer: SEARCH });
  await expect(page).toHaveURL(/\/en\/$/);
  await page.waitForLoadState("networkidle");
  expect(settings).toEqual([]);
  expect(asked).toEqual([]);

  await page.evaluate(() => window.__show());
  await expect.poll(() => page.evaluate(() => window.__counted)).toEqual({ siteId: SETTINGS.siteId, referrer: SEARCH });
  await context.close();
});

test("a browser without AbortSignal.timeout is counted all the same", async ({ page, context, baseURL, request }) => {
  await skipWhereRefused(request);
  const asked = await deploy(context, baseURL);
  await page.addInitScript(() => {
    delete (AbortSignal as { timeout?: unknown }).timeout;
  });
  await page.goto("/about/");
  await expect.poll(() => asked).toEqual(["/api/script.js", "/api/track"]);
  await expect(credit(page)).toBeVisible();
});

test.describe("with an answer that cannot be used", () => {
  const answers = [
    ["says the settings are wrong", { contentType: "application/json", body: '"invalid"' }],
    ["has a shape of its own", { contentType: "application/json", body: '{"siteId":"ci-site"}' }],
    ["is not JSON", { contentType: "text/html", body: "<!doctype html>" }],
    ["is missing", { status: 404, body: "" }],
    ["fails", { status: 500, body: "" }],
  ] as const;

  for (const [name, answer] of answers) {
    test(`an /analytics.json that ${name} leaves analytics off, with one warning`, async ({ page, context, baseURL }) => {
      await answerOutsiders(context, baseURL);
      await context.route(
        (url) => url.pathname.endsWith("/analytics.json"),
        (route) => route.fulfill(answer),
      );
      const asked = await standIn(context);
      const { said, warnings } = watchConsole(page);
      await page.goto("/about/");
      await expect.poll(() => warnings().length).toBe(1);
      await page.waitForLoadState("networkidle");

      expect(warnings()).toHaveLength(1);
      await expect(tag(page)).toHaveCount(0);
      await expect(credit(page)).toBeHidden();
      expect(asked).toEqual([]);
      expect(said.filter((message) => message.type === "pageerror")).toEqual([]);
    });
  }

  test("an /analytics.json that is never answered is given up on, with one warning, after the page has loaded", async ({ page, context, baseURL }) => {
    await answerOutsiders(context, baseURL);
    await context.route(
      (url) => url.pathname.endsWith("/analytics.json"),
      () => {},
    );
    const { warnings } = watchConsole(page);
    await page.goto("/downloads/", { waitUntil: "load", timeout: 10_000 });
    expect(await loadEnd(page)).toBeLessThan(5000);
    expect(warnings()).toEqual([]);
    await expectSwitchToWork(page);
    await expect.poll(() => warnings().length, { timeout: 10_000 }).toBe(1);
    await expect(tag(page)).toHaveCount(0);
  });
});

test.describe("with Rybbit up", () => {
  test("one script is added, only after load, with the site's id, and it can send the visit", async ({ page, context, baseURL, request }) => {
    await skipWhereRefused(request);
    const asked = await deploy(context, baseURL);
    const { said } = watchConsole(page);
    await page.addInitScript(() => {
      window.__addedWhile = [];
      new MutationObserver((records) => {
        for (const node of records.flatMap((record) => [...record.addedNodes])) {
          if (node instanceof HTMLScriptElement && node.dataset.siteId !== undefined) {
            window.__addedWhile.push(document.readyState);
          }
        }
      }).observe(document, { childList: true, subtree: true });
      // Registered before the page's own listener, so it sees the page as load finds it.
      addEventListener("load", () => {
        window.__tagsAtLoad = document.querySelectorAll("script[data-site-id]").length;
      });
    });
    await page.goto("/downloads/", { waitUntil: "load" });

    await expect.poll(() => asked).toEqual(["/api/script.js", "/api/track"]);
    await expect(tag(page)).toHaveCount(1);
    await expect(tag(page)).toHaveAttribute("src", SETTINGS.scriptUrl);
    await expect(tag(page)).toHaveAttribute("data-site-id", SETTINGS.siteId);
    await expect(tag(page)).toHaveJSProperty("async", true);
    expect(await page.evaluate(() => [window.__tagsAtLoad, window.__addedWhile])).toEqual([0, ["complete"]]);
    expect(await page.evaluate(() => window.__counted?.siteId)).toBe(SETTINGS.siteId);
    await expectSwitchToWork(page);
    expect(said).toEqual([]);
  });

  for (const lang of langs) {
    const text = { en, ro }[lang].about.credits.visits;

    test(`${address(lang, "/about/")}: the Credits say where visits are counted`, async ({ page, context, baseURL, request }) => {
      await skipWhereRefused(request);
      await deploy(context, baseURL);
      await page.goto(address(lang, "/about/"));
      await expect(credit(page)).toBeVisible();
      await expect(credit(page).locator("dt")).toHaveText(text.label);
      await expect(credit(page).locator("dd")).toHaveText(text.text.replace("{host}", HOST));
      // As the other rows are laid out, under them.
      const boxes = await page.locator("#credits dl > div").evaluateAll((rows) => rows.map((row) => [row.querySelector("dt")!.getBoundingClientRect().x, row.querySelector("dd")!.getBoundingClientRect().x]));
      expect(boxes.at(-1)).toEqual(boxes[0]);
    });
  }

  test("a visitor who is moved to the other language takes the referrer along", async ({ browser, baseURL, request }) => {
    await skipWhereRefused(request);
    const context = await browser.newContext({ timezoneId: "America/New_York", baseURL });
    await deploy(context, baseURL);
    const page = await context.newPage();
    await page.goto("/", { referer: SEARCH });
    await expect(page).toHaveURL(/\/en\/$/);
    await expect.poll(() => page.evaluate(() => window.__counted)).toEqual({ siteId: SETTINGS.siteId, referrer: SEARCH });
    expect(await page.evaluate((key) => sessionStorage.getItem(key), REFERRER_KEY)).toBeNull();
    await context.close();
  });

  test("a visitor whose storage refuses the referrer is moved all the same", async ({ browser, baseURL, request }) => {
    await skipWhereRefused(request);
    const context = await browser.newContext({ timezoneId: "America/New_York", baseURL });
    await deploy(context, baseURL);
    await context.addInitScript((refused) => {
      const set = Storage.prototype.setItem;
      Storage.prototype.setItem = function (key: string, value: string) {
        if (key === refused) {
          throw new DOMException("full", "QuotaExceededError");
        }
        set.call(this, key, value);
      };
    }, REFERRER_KEY);
    const page = await context.newPage();
    const { said } = watchConsole(page);
    await page.goto("/", { referer: SEARCH });
    await expect(page).toHaveURL(/\/en\/$/);
    await expect.poll(() => page.evaluate(() => window.__counted)).toEqual({ siteId: SETTINGS.siteId, referrer: "" });
    expect(said).toEqual([]);
    await context.close();
  });
});

test.describe("with Rybbit broken", () => {
  for (const [rybbit, how, warned] of [
    ["refused", "refuses the connection", 1],
    ["silent", "never answers", 0],
    ["failing", "answers 500", 1],
    ["throwing", "sends a script that throws", 0],
  ] as const) {
    test(`a Rybbit that ${how} costs the page nothing`, async ({ page, context, baseURL, request }) => {
      await skipWhereRefused(request);
      await deploy(context, baseURL, { rybbit });
      const { said, warnings } = watchConsole(page);
      await page.goto("/downloads/", { waitUntil: "load", timeout: 10_000 });
      expect(await loadEnd(page)).toBeLessThan(5000);
      await expect(tag(page)).toHaveCount(1);
      await expectSwitchToWork(page);

      if (rybbit === "throwing") {
        // The error is Rybbit's own, and none of the site's scripts throws with it.
        await expect.poll(() => said.filter((message) => message.type === "pageerror").map((message) => message.text)).toEqual([expect.stringContaining("stand-in")]);
      } else {
        await expect.poll(() => warnings().length).toBe(warned);
        expect(said.filter((message) => message.type === "pageerror")).toEqual([]);
      }
      if (warned === 1) {
        expect(warnings()[0]).toContain("did not load");
      }
    });
  }
});

// An image set to a real Rybbit must count no test's visit.
test("a test that names no Rybbit has its pages told that no visit is counted", async ({ page, browser, baseURL }) => {
  const own = await browser.newContext({ baseURL });
  for (const each of [page, await own.newPage()]) {
    await answerOutsiders(each.context(), baseURL);
    const answered = each.waitForResponse((response) => response.url().endsWith("/analytics.json"));
    await each.goto("/about/");
    expect((await answered).headers()["x-answered-by"]).toBe("the tests");
    await each.waitForLoadState("networkidle");
    await expect(tag(each)).toHaveCount(0);
  }
  await own.close();
});

test("what the server in front says is what the page does", async ({ page, context, baseURL, request }) => {
  await context.unroute(SETTINGS_URLS);
  await answerOutsiders(context, baseURL);
  const asked = await standIn(context);
  const answer: unknown = await (await request.get("/analytics.json")).json();
  const settings = readSettings(answer);
  expect(settings !== undefined || answer === "invalid", `/analytics.json says ${JSON.stringify(answer)}`).toBe(true);
  await page.goto("/");
  await page.waitForLoadState("networkidle");

  if (!settings) {
    await expect(tag(page)).toHaveCount(0);
    return;
  }
  await expect(tag(page)).toHaveAttribute("data-site-id", settings.siteId);
  await expect(tag(page)).toHaveAttribute("src", settings.scriptUrl);
  // The server's own policy lets the script load and send, which only a stand-in's address can show.
  if (settings.scriptUrl.startsWith(`${ORIGIN}/`)) {
    await expect.poll(() => asked.length).toBe(2);
    expect(await page.evaluate(() => window.__counted?.siteId)).toBe(settings.siteId);
  }
});
