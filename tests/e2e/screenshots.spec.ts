import type { Browser, Locator, Page } from "@playwright/test";
import { en } from "../../src/i18n/en";
import { ro } from "../../src/i18n/ro";
import { PHONE, WIDE } from "./support/mockup";
import { address, expect, keepLanguage, langs, test, watchErrors, type Lang } from "./support/site";

const dictionaries = { en, ro };

/** The mock-up's 18 pictures in its order: the client, and the key of the caption in the dictionaries. */
const order = [
  ["desktop", "desktopYourTurn"],
  ["desktop", "bidding"],
  ["desktop", "sixPlayers"],
  ["desktop", "forehead"],
  ["desktop", "finalResults"],
  ["desktop", "roundHistory"],
  ["desktop", "roBidding"],
  ["desktop", "roRules"],
  ["browser", "browserHand"],
  ["browser", "browserOnline"],
  ["browser", "browserLobby"],
  ["browser", "browserMenu"],
  ["terminal", "terminalMenu"],
  ["terminal", "terminalOpponents"],
  ["terminal", "bidding"],
  ["terminal", "terminalYourTurn"],
  ["terminal", "forehead"],
  ["terminal", "terminalFinalResults"],
] as const;

const filterCounts = { all: 18, desktop: 8, terminal: 6, browser: 4 } as const;
type Filter = keyof typeof filterCounts;

/** The same list under a filter: the pictures of a client, in the same order. */
const under = (filter: Filter) => order.filter(([client]) => filter === "all" || client === filter);

const tiles = (page: Page) => page.locator("li[data-client]:not([hidden]) a[data-tile]");
const viewer = (page: Page) => page.locator("#screenshot-viewer");
const position = (lang: Lang, n: number, total: number) => dictionaries[lang].screenshots.viewer.position.replace("{n}", String(n)).replace("{total}", String(total));

async function filterButton(page: Page, lang: Lang, filter: Filter): Promise<Locator> {
  const text = dictionaries[lang];
  const label = filter === "all" ? text.screenshots.all : text.clients[filter];
  return page.getByRole("group", { name: text.screenshots.filterLabel }).getByRole("button", { name: `${label} ${filterCounts[filter]}`, exact: true });
}

/** Where the open viewer is: its client, caption and position. */
async function shownIn(page: Page): Promise<{ client: string; caption: string; position: string; alt: string; src: string }> {
  const dialog = viewer(page);
  return {
    client: ((await dialog.locator("[data-viewer-client]").textContent()) ?? "").trim(),
    caption: ((await dialog.locator("[data-viewer-caption]").textContent()) ?? "").trim(),
    position: ((await dialog.locator("[data-viewer-position]").textContent()) ?? "").trim(),
    alt: (await dialog.locator("img").getAttribute("alt")) ?? "",
    src: (await dialog.locator("img").getAttribute("src")) ?? "",
  };
}

/** Opens the viewer from the nth showing tile with a click, as a visitor with a mouse does. */
async function openFrom(page: Page, index = 0): Promise<void> {
  await tiles(page).nth(index).click();
  await expect(viewer(page)).toHaveJSProperty("open", true);
}

/**
 * Presses Escape and waits for the dialog's close event, which comes as a task of its own: the script puts the
 * viewer in order (its picture, the focus) when it runs, so what the page shows is settled only after it.
 */
async function closeWithEscape(page: Page): Promise<void> {
  await page.evaluate(() => {
    const dialog = document.querySelector("#screenshot-viewer") as HTMLDialogElement;
    (window as unknown as { closeSeen: Promise<void> }).closeSeen = new Promise<void>((resolve) => dialog.addEventListener("close", () => resolve(), { once: true }));
  });
  await page.keyboard.press("Escape");
  await page.evaluate(() => (window as unknown as { closeSeen: Promise<void> }).closeSeen);
}

/** Where the focus is: in the open viewer, in the browser's own controls (the page has none), or on a part of the page behind. */
const focusAt = (page: Page) =>
  page.evaluate(() => {
    const active = document.activeElement;
    if (active === null || active === document.body) {
      return "outside the page";
    }
    return document.querySelector("#screenshot-viewer")?.contains(active) ? "viewer" : "page behind";
  });

for (const lang of langs) {
  const text = dictionaries[lang];
  const page_ = text.screenshots;
  const url = address(lang, "/screenshots/");

  test.describe(url, () => {
    test.beforeEach(async ({ page }) => {
      await page.goto(url);
      await page.evaluate(() => document.fonts.ready);
    });

    test("has the title, the tagline, four filters and the 18 tiles in the mock-up's order", async ({ page }) => {
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(page_.title);
      await expect(page.locator(".page-tagline")).toHaveText(page_.subtitle);
      const group = page.getByRole("group", { name: page_.filterLabel });
      await expect(group).toBeVisible();
      await expect(group.getByRole("button")).toHaveText([`${page_.all} 18`, `${text.clients.desktop} 8`, `${text.clients.terminal} 6`, `${text.clients.browser} 4`]);

      const grid = page.getByRole("region", { name: page_.gridLabel });
      await expect(grid.locator("li")).toHaveCount(18);
      await expect(grid.locator("[data-badge]")).toHaveText(order.map(([client]) => text.clients[client]));
      await expect(grid.locator("[data-caption]")).toHaveText(order.map(([, key]) => page_.captions[key]));
      // The mock-up's whole text, ahead of the visible one, is for screen readers.
      await expect(grid.locator("a[data-tile]").first()).toContainText(page_.enlarge.trim());
      await expect(page.locator("#motion-title")).toHaveText(page_.motion);
    });

    test("marks the Romanian words in the English captions with their language", async ({ page }) => {
      const marked = page.locator("[data-caption] [lang]");
      if (lang === "en") {
        await expect(marked).toHaveText(["Licitație", "Regulile pe scurt"]);
        await expect(marked.first()).toHaveAttribute("lang", "ro");
      } else {
        await expect(marked).toHaveCount(0);
      }
    });

    test("each filter shows exactly its tiles and keeps the counts, and the pressed one follows", async ({ page }) => {
      for (const filter of Object.keys(filterCounts) as Filter[]) {
        await (await filterButton(page, lang, filter)).click();
        await expect(tiles(page)).toHaveCount(filterCounts[filter]);
        await expect(page.locator("[data-caption]:visible")).toHaveText(under(filter).map(([, key]) => page_.captions[key]));
        for (const other of Object.keys(filterCounts) as Filter[]) {
          await expect(await filterButton(page, lang, other), `${other} while ${filter} is picked`).toHaveAttribute("aria-pressed", String(other === filter));
        }
      }
    });

    test("every tile is a link to a picture that answers as an image, in a 16:10 box, whole for the terminal's", async ({ page, request }) => {
      const links = await page.locator("a[data-tile]").evaluateAll((anchors) => anchors.map((anchor) => (anchor as HTMLAnchorElement).getAttribute("href") ?? ""));
      expect(new Set(links).size).toBe(18);
      for (const href of links) {
        const answer = await request.get(href);
        expect(answer.status(), href).toBe(200);
        expect(answer.headers()["content-type"], href).toBe("image/webp");
      }

      // The box is 16:10 inside its bottom border, which comes on top of it.
      const boxes = await page.locator(".thumb").evaluateAll((thumbs) =>
        thumbs.map((thumb) => {
          const rect = thumb.getBoundingClientRect();
          const fit = getComputedStyle(thumb.querySelector("img") as HTMLElement).objectFit;
          return { width: rect.width, height: rect.height, fit, alt: thumb.querySelector("img")?.getAttribute("alt") };
        }),
      );
      expect(boxes).toHaveLength(18);
      boxes.forEach((box, index) => {
        expect(Math.abs(box.height - 1 - box.width / 1.6), `tile ${index + 1}`).toBeLessThan(0.6);
        expect(box.fit, `tile ${index + 1}`).toBe(order[index][0] === "terminal" ? "contain" : "cover");
        expect(box.alt).toBe("");
      });
    });

    test("loads the first row's pictures at once and the others when they come near", async ({ page }) => {
      const loading = await page.locator(".thumb img").evaluateAll((images) => images.map((image) => image.getAttribute("loading")));
      expect(loading.slice(0, 3)).toEqual(["eager", "eager", "eager"]);
      expect(loading.slice(3)).toEqual(Array(15).fill("lazy"));
    });

    test("has no filters, and every tile, when no script has run", async ({ browser }) => {
      const context = await browser.newContext({ javaScriptEnabled: false });
      const quiet = await context.newPage();
      await quiet.goto(url);
      await expect(quiet.locator("li[data-client]:visible")).toHaveCount(18);
      await expect(quiet.getByRole("group", { name: page_.filterLabel })).toBeHidden();
      await expect(quiet.locator("#screenshot-viewer")).toBeHidden();
      await expect(quiet.locator("dialog[open]")).toHaveCount(0);

      // A tile opens the picture itself.
      const first = quiet.locator("a[data-tile]").first();
      const href = (await first.getAttribute("href")) ?? "";
      await Promise.all([quiet.waitForURL(`**${href}`), first.click()]);
      expect(new URL(quiet.url()).pathname).toBe(href);
      await expect(quiet.locator("img")).toHaveCount(1);
      await context.close();
    });

    test("has the clips with their own controls and posters, and the viewer's page has no dialog showing, when no script has run", async ({ browser }) => {
      const context = await browser.newContext({ javaScriptEnabled: false });
      const quiet = await context.newPage();
      await quiet.goto(url);
      const clips = quiet.locator("video[data-clip]");
      await expect(clips).toHaveCount(2);
      for (let index = 0; index < 2; index += 1) {
        const clip = clips.nth(index);
        await expect(clip).toHaveAttribute("controls", "");
        await expect(clip).toHaveAttribute("poster", /\.webp$/);
        await expect(clip).toHaveAttribute("preload", "none");
        expect(await clip.evaluate((video: HTMLVideoElement) => video.paused)).toBe(true);
      }
      await expect(quiet.locator("[data-clip-button]:visible")).toHaveCount(0);
      await context.close();
    });
  });

  test.describe(`${url}, the viewer`, () => {
    test.beforeEach(async ({ page }) => {
      await page.goto(url);
      await page.evaluate(() => document.fonts.ready);
    });

    test("opens from a tile with its client, caption and position, and the picture is the one the tile links to", async ({ page }) => {
      expect(await page.evaluate(() => scrollY)).toBe(0);
      await expect(viewer(page)).not.toHaveJSProperty("open", true);
      const href = (await tiles(page).first().getAttribute("href")) ?? "";
      await openFrom(page);
      const shown = await shownIn(page);
      expect(shown.client).toBe(text.clients.desktop);
      expect(shown.caption).toBe(page_.captions.desktopYourTurn);
      expect(shown.alt).toBe("");
      expect(shown.position).toBe(position(lang, 1, 18));
      expect(new URL(shown.src).pathname).toBe(href);
      await expect(viewer(page)).toHaveAccessibleName(page_.gridLabel);
      // The first control is where the focus starts.
      await expect(viewer(page).getByRole("button", { name: page_.viewer.close })).toBeFocused();
      // The picture is the full-size file, and it is there once it has loaded.
      await expect.poll(() => viewer(page).locator("img").evaluate((image: HTMLImageElement) => image.complete && image.naturalWidth)).toBe(1920);
      await expect(viewer(page).locator("img")).toBeVisible();
    });

    // The caption is in a live region under the picture, so a picture that was named by it as well would be read twice.
    test("holds no picture a screen reader would name, and says each caption once, in the caption", async ({ page }) => {
      await openFrom(page);
      const dialog = viewer(page);
      await expect(dialog.locator("img")).toHaveAttribute("alt", "");
      await expect(dialog.getByRole("img")).toHaveCount(0);
      const expectCaptionOnce = async () => {
        const caption = (await shownIn(page)).caption;
        expect(caption).not.toBe("");
        await expect(dialog.locator("figcaption")).toHaveAttribute("aria-live", "polite");
        await expect(dialog.getByText(caption, { exact: true })).toHaveCount(1);
        await expect(dialog.locator("figcaption [data-viewer-caption]")).toHaveText(caption);
        await expect(dialog.getByRole("img")).toHaveCount(0);
      };
      // The first picture, and two more, where the script has changed the picture and its caption.
      await expectCaptionOnce();
      for (let step = 0; step < 2; step += 1) {
        await dialog.getByRole("button", { name: page_.viewer.next }).click();
        await expectCaptionOnce();
      }
    });

    test("keeps a Romanian word of an English caption in its own language", async ({ page }) => {
      test.skip(lang !== "en");
      await openFrom(page, 6);
      await expect(viewer(page).locator("[data-viewer-caption] [lang]")).toHaveText("Licitație");
      await expect(viewer(page).locator("[data-viewer-caption] [lang]")).toHaveAttribute("lang", "ro");
    });

    test("moves with the buttons and the arrow keys, and goes round at both ends", async ({ page }) => {
      await openFrom(page);
      const dialog = viewer(page);
      await dialog.getByRole("button", { name: page_.viewer.next }).click();
      expect((await shownIn(page)).position).toBe(position(lang, 2, 18));
      expect((await shownIn(page)).caption).toBe(page_.captions.bidding);
      await dialog.getByRole("button", { name: page_.viewer.prev }).click();
      expect((await shownIn(page)).position).toBe(position(lang, 1, 18));

      // Back from the first goes to the last, a terminal picture.
      await page.keyboard.press("ArrowLeft");
      let shown = await shownIn(page);
      expect(shown.position).toBe(position(lang, 18, 18));
      expect(shown.client).toBe(text.clients.terminal);
      expect(shown.caption).toBe(page_.captions.terminalFinalResults);
      // And on from the last goes to the first.
      await page.keyboard.press("ArrowRight");
      shown = await shownIn(page);
      expect(shown.position).toBe(position(lang, 1, 18));
      expect(shown.client).toBe(text.clients.desktop);

      for (let step = 2; step <= 18; step += 1) {
        await page.keyboard.press("ArrowRight");
        expect((await shownIn(page)).position).toBe(position(lang, step, 18));
      }
    });

    test("follows the filter: 1 of 6 under Terminal, in the filter's order", async ({ page }) => {
      await (await filterButton(page, lang, "terminal")).click();
      await openFrom(page);
      const expected = under("terminal");
      for (let index = 0; index < expected.length; index += 1) {
        const shown = await shownIn(page);
        expect(shown.position).toBe(position(lang, index + 1, 6));
        expect(shown.client).toBe(text.clients.terminal);
        expect(shown.caption).toBe(page_.captions[expected[index][1]]);
        await page.keyboard.press("ArrowRight");
      }
      expect((await shownIn(page)).position).toBe(position(lang, 1, 6));
    });

    test("closes with Escape, with Close and with a click on the dark ground, and not with a click on the picture", async ({ page, browserName }) => {
      test.skip(browserName === "webkit", "Playwright's WebKit closes the page when the mouse drags a picture");
      const dialog = viewer(page);
      await openFrom(page);
      await page.keyboard.press("Escape");
      await expect(dialog).not.toHaveJSProperty("open", true);

      await openFrom(page);
      await dialog.getByRole("button", { name: page_.viewer.close }).click();
      await expect(dialog).not.toHaveJSProperty("open", true);

      // The dark ground at a corner.
      await openFrom(page);
      await page.mouse.click(6, 300);
      await expect(dialog).not.toHaveJSProperty("open", true);

      // The picture, and the words under it, are not the ground.
      await openFrom(page);
      await dialog.locator("img").click();
      await dialog.locator("[data-viewer-caption]").click();
      await expect(dialog).toHaveJSProperty("open", true);

      // A drag that began on the picture and ended beside it is not a click on the ground.
      const box = (await dialog.locator("img").boundingBox())!;
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await page.mouse.down();
      await page.mouse.move(6, 300, { steps: 4 });
      await page.mouse.up();
      await expect(dialog).toHaveJSProperty("open", true);
    });

    test("closes on a click beside a terminal picture, which is narrower than the room it has", async ({ page }) => {
      await (await filterButton(page, lang, "terminal")).click();
      await openFrom(page);
      const box = (await viewer(page).locator("img").boundingBox())!;
      expect(box.width).toBeLessThan(WIDE.width - 400);
      await page.mouse.click(box.x - 120, box.y + box.height / 2);
      await expect(viewer(page)).not.toHaveJSProperty("open", true);
    });

    test("gives the focus back to the tile that opened it, also when the link was not focused", async ({ page }) => {
      const tile = tiles(page).nth(4);
      await openFrom(page, 4);
      // The browser puts the focus back by itself when the dialog closes, and the close event, where the script does, comes a moment later: wait for it.
      await closeWithEscape(page);
      await expect(tile).toBeFocused();

      // Not focused at all, as Safari leaves a clicked link: a click that comes from a script.
      await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
      expect(await page.evaluate(() => document.activeElement === document.body)).toBe(true);
      await page.evaluate(() => document.querySelectorAll<HTMLAnchorElement>("a[data-tile]")[7].dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, button: 0 })));
      await expect(viewer(page)).toHaveJSProperty("open", true);
      await viewer(page).getByRole("button", { name: page_.viewer.close }).click();
      await expect(tiles(page).nth(7)).toBeFocused();
    });

    test("is used with the keyboard alone: Enter on a tile, the arrow keys, Escape, and the focus back on the tile", async ({ page }) => {
      const tile = tiles(page).nth(2);
      await tile.focus();
      await page.keyboard.press("Enter");
      await expect(viewer(page)).toHaveJSProperty("open", true);
      expect((await shownIn(page)).position).toBe(position(lang, 3, 18));
      await expect(viewer(page).getByRole("button", { name: page_.viewer.close })).toBeFocused();
      await page.keyboard.press("ArrowRight");
      expect((await shownIn(page)).position).toBe(position(lang, 4, 18));
      await page.keyboard.press("Tab");
      await expect(viewer(page).getByRole("button", { name: page_.viewer.prev })).toBeFocused();
      await page.keyboard.press("Enter");
      expect((await shownIn(page)).position).toBe(position(lang, 3, 18));
      await page.keyboard.press("Escape");
      await expect(viewer(page)).not.toHaveJSProperty("open", true);
      await expect(tile).toBeFocused();
    });

    test("shows no picture under another's caption: the old one goes while the next one loads", async ({ page }) => {
      await openFrom(page);
      const picture = viewer(page).locator("img");
      const hrefs = await page.locator("a[data-tile]").evaluateAll((anchors) => anchors.map((anchor) => anchor.getAttribute("href") ?? ""));
      let release = () => {};
      const gate = new Promise<void>((resolve) => (release = resolve));
      await page.route((url) => url.pathname === hrefs[1], async (route) => {
        await gate;
        await route.continue();
      });

      await viewer(page).getByRole("button", { name: page_.viewer.next }).click();
      // The caption is the next picture's at once, and the picture that was there is not shown under it.
      expect((await shownIn(page)).caption).toBe(page_.captions.bidding);
      await expect(picture).toBeHidden();
      expect(await picture.evaluate((image: HTMLImageElement) => image.complete)).toBe(false);
      // Its box is held, so that the caption does not move when the picture comes.
      const held = (await picture.boundingBox())!;
      const caption = (await viewer(page).locator("figcaption").boundingBox())!;
      expect(held.width).toBeGreaterThan(300);

      release();
      await expect(picture).toBeVisible();
      const now = await picture.evaluate((image: HTMLImageElement) => ({ width: image.naturalWidth, path: new URL(image.currentSrc).pathname }));
      expect(now).toEqual({ width: 1920, path: hrefs[1] });
      const after = (await picture.boundingBox())!;
      expect(Math.abs(after.height - held.height)).toBeLessThan(3);
      expect(Math.abs((await viewer(page).locator("figcaption").boundingBox())!.y - caption.y)).toBeLessThan(3);
    });

    // The specification has decode() answer for the picture that is on show until the new file has come, which Firefox does.
    test("keeps the old picture hidden until the new file has come, though decode() answers at once", async ({ page }) => {
      await page.evaluate(() => {
        HTMLImageElement.prototype.decode = () => Promise.resolve();
      });
      await openFrom(page);
      const picture = viewer(page).locator("img");
      const hrefs = await page.locator("a[data-tile]").evaluateAll((anchors) => anchors.map((anchor) => anchor.getAttribute("href") ?? ""));
      let release = () => {};
      const gate = new Promise<void>((resolve) => (release = resolve));
      await page.route((url) => url.pathname === hrefs[1], async (route) => {
        await gate;
        await route.continue();
      });

      await viewer(page).getByRole("button", { name: page_.viewer.next }).click();
      await expect(picture).toBeHidden();
      // Not for a moment only: the file is still held back.
      await page.waitForTimeout(300);
      await expect(picture).toBeHidden();

      release();
      await expect(picture).toBeVisible();
      expect(await picture.evaluate((image: HTMLImageElement) => ({ width: image.naturalWidth, path: new URL(image.currentSrc).pathname }))).toEqual({ width: 1920, path: hrefs[1] });
    });

    // A browser may deliver the load event of a picture that was stepped past after the next one is asked for.
    test("does not take a load event for the new file's while it is held back, and shows no old picture under the new caption", async ({ page }) => {
      await page.evaluate(() => {
        HTMLImageElement.prototype.decode = () => Promise.resolve();
      });
      await openFrom(page);
      const picture = viewer(page).locator("img");
      const hrefs = await page.locator("a[data-tile]").evaluateAll((anchors) => anchors.map((anchor) => anchor.getAttribute("href") ?? ""));
      let release = () => {};
      const gate = new Promise<void>((resolve) => (release = resolve));
      await page.route((url) => url.pathname === hrefs[1], async (route) => {
        await gate;
        await route.continue();
      });

      await viewer(page).getByRole("button", { name: page_.viewer.next }).click();
      await expect(picture).toBeHidden();
      await picture.dispatchEvent("load");
      await page.waitForTimeout(300);
      await expect(picture).toBeHidden();
      await expect(picture).toHaveClass(/pending/);

      release();
      await expect(picture).toBeVisible();
      expect(await picture.evaluate((image: HTMLImageElement) => ({ width: image.naturalWidth, path: new URL(image.currentSrc).pathname }))).toEqual({ width: 1920, path: hrefs[1] });
    });

    // The error event of a file that has not come is no more the new picture's than its load event is.
    test("does not take an error event for the new file's while it is held back, and shows no old picture under the new caption", async ({ page }) => {
      await page.evaluate(() => {
        HTMLImageElement.prototype.decode = () => Promise.resolve();
      });
      await openFrom(page);
      const picture = viewer(page).locator("img");
      const hrefs = await page.locator("a[data-tile]").evaluateAll((anchors) => anchors.map((anchor) => anchor.getAttribute("href") ?? ""));
      let release = () => {};
      const gate = new Promise<void>((resolve) => (release = resolve));
      await page.route((url) => url.pathname === hrefs[1], async (route) => {
        await gate;
        await route.continue();
      });

      await viewer(page).getByRole("button", { name: page_.viewer.next }).click();
      await expect(picture).toBeHidden();
      await picture.dispatchEvent("error");
      await page.waitForTimeout(300);
      await expect(picture).toBeHidden();
      await expect(picture).toHaveClass(/pending/);

      release();
      await expect(picture).toBeVisible();
      expect(await picture.evaluate((image: HTMLImageElement) => ({ width: image.naturalWidth, path: new URL(image.currentSrc).pathname }))).toEqual({ width: 1920, path: hrefs[1] });
    });

    // A file that fails ends as it always has: the viewer is not left waiting, and the next picture is shown.
    test("is not left waiting by a file that fails, and shows the next picture that loads", async ({ page }) => {
      await openFrom(page);
      const picture = viewer(page).locator("img");
      const next = viewer(page).getByRole("button", { name: page_.viewer.next });
      const hrefs = await page.locator("a[data-tile]").evaluateAll((anchors) => anchors.map((anchor) => anchor.getAttribute("href") ?? ""));
      await page.route((url) => url.pathname === hrefs[1], (route) => route.abort());

      await next.click();
      await expect(picture).not.toHaveClass(/pending/);
      expect((await shownIn(page)).caption).toBe(page_.captions.bidding);
      expect((await shownIn(page)).position).toBe(position(lang, 2, 18));

      await next.click();
      await expect(picture).toBeVisible();
      await expect.poll(() => picture.evaluate((image: HTMLImageElement) => ({ width: image.naturalWidth, path: new URL(image.currentSrc).pathname }))).toEqual({ width: 1920, path: hrefs[2] });
      await expect(picture).not.toHaveClass(/pending/);
    });

    // The listeners of a picture that has come, or that was stepped past, must not pile up on the one image.
    test("leaves no listener of an earlier picture on the image", async ({ page, browserName }) => {
      test.skip(browserName !== "chromium", "the listeners are counted through Chromium's protocol");
      const client = await page.context().newCDPSession(page);
      const waiting = async (): Promise<number> => {
        const { result } = await client.send("Runtime.evaluate", { expression: "document.querySelector('[data-viewer-image]')" });
        const { listeners } = await client.send("DOMDebugger.getEventListeners", { objectId: result.objectId ?? "" });
        return listeners.filter((listener) => listener.type === "load" || listener.type === "error").length;
      };
      const idle = await waiting();
      await openFrom(page);
      const picture = viewer(page).locator("img");
      const next = viewer(page).getByRole("button", { name: page_.viewer.next });
      // Once a picture has come, nothing is waited for.
      for (let step = 0; step < 4; step += 1) {
        await expect(picture).toBeVisible();
        expect(await waiting(), `after ${step + 1} pictures`).toBe(idle);
        await next.click();
      }

      // With two files held back, only the later one is waited for: a listener for each of load and error.
      await expect(picture).toBeVisible();
      const hrefs = await page.locator("a[data-tile]").evaluateAll((anchors) => anchors.map((anchor) => anchor.getAttribute("href") ?? ""));
      let release = () => {};
      const gate = new Promise<void>((resolve) => (release = resolve));
      await page.route((url) => url.pathname === hrefs[5] || url.pathname === hrefs[6], async (route) => {
        await gate;
        await route.continue();
      });
      await next.click();
      await expect(picture).toBeHidden();
      await next.click();
      expect(await waiting()).toBe(idle + 2);
      release();
      await expect(picture).toBeVisible();
      expect(await waiting()).toBe(idle);
    });

    // The same file is asked for again, which must still end with the picture shown.
    test("shows the picture when the viewer is opened again on the same screenshot", async ({ page }) => {
      await openFrom(page);
      await expect(viewer(page).locator("img")).toBeVisible();
      await closeWithEscape(page);
      await openFrom(page);
      await expect(viewer(page).locator("img")).toBeVisible();
      await expect(viewer(page).locator("img")).not.toHaveClass(/pending/);
      await expect.poll(() => viewer(page).locator("img").evaluate((image: HTMLImageElement) => image.complete && image.naturalWidth)).toBe(1920);
    });

    // The caption stays put when the picture comes, in a desktop's window and in a big screen's, for a picture
    // that is wider than tall and for the terminal's, which is square and never grows past its own size.
    for (const [windowName, size] of [
      ["1440 x 900", { width: 1440, height: 900 }],
      ["2560 x 1300", { width: 2560, height: 1300 }],
    ] as const) {
      for (const filter of ["desktop", "terminal"] as const) {
        test(`keeps the caption where it is when a ${filter} picture comes, at ${windowName}`, async ({ page, browserName }) => {
          test.skip(browserName === "webkit", "WebKit's boxes differ by a fraction of a pixel over 1");
          await page.setViewportSize(size);
          await (await filterButton(page, lang, filter)).click();
          await openFrom(page);
          const picture = viewer(page).locator("img");
          const second = (await tiles(page).nth(1).getAttribute("href")) ?? "";
          let release = () => {};
          const gate = new Promise<void>((resolve) => (release = resolve));
          await page.route((url) => url.pathname === second, async (route) => {
            await gate;
            await route.continue();
          });
          await viewer(page).getByRole("button", { name: page_.viewer.next }).click();
          await expect(picture).toBeHidden();
          const held = (await picture.boundingBox())!;
          const caption = (await viewer(page).locator("figcaption").boundingBox())!;

          release();
          await expect(picture).toBeVisible();
          await expect.poll(() => picture.evaluate((image: HTMLImageElement) => image.complete && image.naturalWidth > 0)).toBe(true);
          const after = (await picture.boundingBox())!;
          const captionAfter = (await viewer(page).locator("figcaption").boundingBox())!;
          expect(Math.abs(after.width - held.width), "the box's width").toBeLessThanOrEqual(1);
          expect(Math.abs(after.height - held.height), "the box's height").toBeLessThanOrEqual(1);
          expect(Math.abs(captionAfter.y - caption.y), "the caption's place").toBeLessThanOrEqual(1);
        });
      }
    }

    test("ignores a picture that arrives after the visitor has moved on", async ({ page }) => {
      await openFrom(page);
      const picture = viewer(page).locator("img");
      const hrefs = await page.locator("a[data-tile]").evaluateAll((anchors) => anchors.map((anchor) => anchor.getAttribute("href") ?? ""));
      let release = () => {};
      const gate = new Promise<void>((resolve) => (release = resolve));
      await page.route((url) => url.pathname === hrefs[1], async (route) => {
        await gate;
        await route.continue();
      });

      await viewer(page).getByRole("button", { name: page_.viewer.next }).click();
      await expect(picture).toBeHidden();
      await viewer(page).getByRole("button", { name: page_.viewer.next }).click();
      await expect(picture).toBeVisible();
      const current = () => picture.evaluate((image: HTMLImageElement) => new URL(image.currentSrc).pathname);
      expect(await current()).toBe(hrefs[2]);

      // The slow one answers now, for a picture nobody is looking at.
      release();
      await page.waitForTimeout(400);
      expect(await current()).toBe(hrefs[2]);
      await expect(picture).toBeVisible();
      expect((await shownIn(page)).position).toBe(position(lang, 3, 18));
      expect((await shownIn(page)).caption).toBe(page_.captions.sixPlayers);
    });

    test("opens another tile with no trace of the last picture, and clears it when it closes", async ({ page }) => {
      const picture = viewer(page).locator("img");
      const hrefs = await page.locator("a[data-tile]").evaluateAll((anchors) => anchors.map((anchor) => anchor.getAttribute("href") ?? ""));
      await openFrom(page, 0);
      await expect(picture).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(viewer(page)).not.toHaveJSProperty("open", true);
      await expect(picture).not.toHaveAttribute("src");

      let release = () => {};
      const gate = new Promise<void>((resolve) => (release = resolve));
      await page.route((url) => url.pathname === hrefs[4], async (route) => {
        await gate;
        await route.continue();
      });
      await openFrom(page, 4);
      expect((await shownIn(page)).caption).toBe(page_.captions.finalResults);
      await expect(picture).toBeHidden();
      expect(await picture.evaluate((image: HTMLImageElement) => image.complete && image.naturalWidth > 0)).toBe(false);

      release();
      await expect(picture).toBeVisible();
      expect(await picture.evaluate((image: HTMLImageElement) => new URL(image.currentSrc).pathname)).toBe(hrefs[4]);
    });

    test("is not confused by a close that is announced after it opened again", async ({ page }) => {
      // The dialog's close event comes as a later task: close it and open another tile in the same one.
      await openFrom(page, 2);
      await page.evaluate(() => {
        const dialog = document.querySelector("#screenshot-viewer") as HTMLDialogElement;
        dialog.close();
        document.querySelectorAll<HTMLAnchorElement>("a[data-tile]")[5].dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, button: 0 }));
      });
      await page.waitForTimeout(100);
      await expect(viewer(page)).toHaveJSProperty("open", true);
      expect((await shownIn(page)).position).toBe(position(lang, 6, 18));
      await expect(viewer(page).locator("img")).toBeVisible();
      expect(await viewer(page).locator("img").evaluate((image: HTMLImageElement) => image.naturalWidth)).toBe(1920);

      await page.keyboard.press("Escape");
      await expect(tiles(page).nth(5)).toBeFocused();
    });

    test("keeps the Tab key off the page behind, both ways round", async ({ page }) => {
      await openFrom(page);
      // The dialog has three controls. After the last the browser may take the focus to its own, and the page has none to give it: it never goes to the page behind.
      const seen = new Set<string>();
      for (let press = 0; press < 9; press += 1) {
        await page.keyboard.press("Tab");
        const at = await focusAt(page);
        expect(at, `after Tab ${press + 1}`).not.toBe("page behind");
        seen.add(await viewer(page).evaluate((dialog) => (dialog.contains(document.activeElement) ? ((document.activeElement as HTMLElement).dataset.viewerClose !== undefined ? "close" : "step") : "none")));
      }
      expect(seen.has("close")).toBe(true);
      expect(seen.has("step")).toBe(true);
      for (let press = 0; press < 9; press += 1) {
        await page.keyboard.press("Shift+Tab");
        expect(await focusAt(page), `after Shift+Tab ${press + 1}`).not.toBe("page behind");
      }
    });

    test("still moves with the arrow keys after a click on the picture", async ({ page }) => {
      await openFrom(page);
      await viewer(page).locator("img").click();
      await page.keyboard.press("ArrowRight");
      expect((await shownIn(page)).position).toBe(position(lang, 2, 18));
      await viewer(page).locator("[data-viewer-caption]").click();
      await page.keyboard.press("ArrowLeft");
      expect((await shownIn(page)).position).toBe(position(lang, 1, 18));
    });

    test("does nothing with the arrow keys when it is closed, and takes no key of the page", async ({ page }) => {
      await openFrom(page);
      await closeWithEscape(page);
      const before = await shownIn(page);
      await page.keyboard.press("ArrowRight");
      await page.keyboard.press("ArrowLeft");
      await expect(viewer(page)).not.toHaveJSProperty("open", true);
      expect(await shownIn(page)).toEqual(before);
    });

    test("is not the page's scroll: the page behind stays where it was", async ({ page }) => {
      await page.evaluate(() => scrollTo(0, 600));
      await expect.poll(() => page.evaluate(() => scrollY)).toBe(600);
      await openFrom(page, 4);
      expect(await page.evaluate(() => getComputedStyle(document.documentElement).overflow)).toBe("hidden");
      await page.mouse.wheel(0, 500);
      expect(await page.evaluate(() => scrollY)).toBe(600);
      await page.keyboard.press("Escape");
      expect(await page.evaluate(() => getComputedStyle(document.documentElement).overflow)).not.toBe("hidden");
    });

    test("follows the link itself for a Ctrl-click, and shows no viewer", async ({ page, context }) => {
      const href = (await tiles(page).first().getAttribute("href")) ?? "";
      const [opened] = await Promise.all([context.waitForEvent("page"), tiles(page).first().click({ modifiers: ["Control"] })]);
      await opened.waitForLoadState();
      expect(new URL(opened.url()).pathname).toBe(href);
      await expect(viewer(page)).not.toHaveJSProperty("open", true);
      await opened.close();
    });
  });

  test(`${url} has the clips with the right files, and the right desktop clip`, async ({ page, request, browserName }) => {
    test.skip(browserName === "webkit", "WebKit asks for the first source's address though the clip is not to load, and cancels the request");
    const media: string[] = [];
    page.on("request", (candidate) => {
      if (candidate.resourceType() === "media" || /\.(webm|mp4)(\?|$)/.test(candidate.url())) {
        media.push(candidate.url());
      }
    });
    await page.goto(url);
    await page.waitForLoadState("networkidle");
    // Nothing of a video is fetched until it plays.
    expect(media).toEqual([]);

    const clips = page.locator("video[data-clip]");
    await expect(clips).toHaveCount(2);
    const sources = await clips.evaluateAll((videos) => videos.map((video) => [...video.querySelectorAll("source")].map((source) => ({ src: source.getAttribute("src") ?? "", type: source.getAttribute("type") ?? "" }))));
    for (const group of sources) {
      expect(group.map((source) => source.type)).toEqual(["video/webm", "video/mp4"]);
      for (const source of group) {
        const answer = await request.get(source.src, { headers: { Range: "bytes=0-99" } });
        expect(answer.status(), source.src).toBe(206);
        expect(answer.headers()["content-type"], source.src).toBe(source.type);
      }
    }
    // The Romanian page has the desktop client's Romanian clip; the terminal's clip is the same in both.
    if (lang === "ro") {
      expect(sources[0][0].src).toContain("desktop-ro-gameplay");
    } else {
      expect(sources[0][0].src).toContain("desktop-gameplay");
      expect(sources[0][0].src).not.toContain("-ro-");
    }
    expect(sources[1][0].src).toContain("terminal-gameplay");

    // Each is named by its own caption.
    await expect(clips.nth(0)).toHaveAccessibleName(page_.clips.desktop);
    await expect(clips.nth(1)).toHaveAccessibleName(page_.clips.terminal);
    for (const [index, client] of (["desktop", "terminal"] as const).entries()) {
      await expect(page.locator(`#clip-${client}-caption`)).toHaveText(page_.clips[client]);
      await expect(clips.nth(index)).toHaveJSProperty("muted", true);
      await expect(clips.nth(index)).toHaveJSProperty("loop", true);
    }
  });

  test(`${url} plays a clip when it is on screen, stops it off screen, and the button pauses it for good`, async ({ page }) => {
    await page.goto(url);
    await page.evaluate(() => document.fonts.ready);
    const clip = page.locator("video[data-clip]").first();
    const button = page.locator("[data-clip-button]").first();
    const paused = () => clip.evaluate((video: HTMLVideoElement) => video.paused);

    // The browser's controls are gone, and the button is there, naming what it does and the clip.
    await expect(clip).not.toHaveAttribute("controls");
    await expect(button).toBeVisible();
    await clip.scrollIntoViewIfNeeded();
    await expect.poll(paused).toBe(false);
    await expect(button).toHaveAccessibleName(`${page_.clipPause} ${page_.clips.desktop}`);
    await expect.poll(() => clip.evaluate((video: HTMLVideoElement) => video.currentTime)).toBeGreaterThan(0);

    // Scrolled away, it stops.
    await page.evaluate(() => scrollTo(0, 0));
    await expect.poll(paused).toBe(true);
    // Back on screen, it plays again: nobody paused it.
    await clip.scrollIntoViewIfNeeded();
    await expect.poll(paused).toBe(false);

    // The visitor pauses it: the button changes its name, and the clip stays paused through a scroll away and back.
    await button.click();
    await expect.poll(paused).toBe(true);
    await expect(button).toHaveAccessibleName(`${page_.clipPlay} ${page_.clips.desktop}`);
    await page.evaluate(() => scrollTo(0, 0));
    await clip.scrollIntoViewIfNeeded();
    await page.waitForTimeout(800);
    expect(await paused()).toBe(true);

    // And plays when asked, and then goes with the page as before.
    await button.click();
    await expect.poll(paused).toBe(false);
    await expect(button).toHaveAccessibleName(`${page_.clipPause} ${page_.clips.desktop}`);
  });

  test(`${url} stops the clips while the viewer is open, and starts them again when it closes, unless the visitor had paused one`, async ({ page }) => {
    await page.goto(url);
    await page.evaluate(() => document.fonts.ready);
    const clips = page.locator("video[data-clip]");
    const paused = (index: number) => clips.nth(index).evaluate((video: HTMLVideoElement) => video.paused);
    // The last tile, with the page scrolled to it and the clips below it still on the screen: the focus that comes
    // back to it when the viewer closes then has nowhere to scroll to, and the clips stay where they were.
    const last = page.locator("a[data-tile]").last();
    await last.evaluate((tile) => scrollTo(0, tile.getBoundingClientRect().top + scrollY - 8));
    for (const index of [0, 1]) {
      await expect.poll(() => paused(index)).toBe(false);
    }
    const open = () =>
      page.evaluate(() => document.querySelectorAll<HTMLAnchorElement>("a[data-tile]")[17].dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, button: 0 })));
    await open();
    await expect(viewer(page)).toHaveJSProperty("open", true);
    for (const index of [0, 1]) {
      await expect.poll(() => paused(index), `clip ${index} behind the viewer`).toBe(true);
      // Still on the screen, behind the viewer's ground: it is the viewer that stops it, not the page leaving it.
      expect(await clips.nth(index).evaluate((video) => video.getBoundingClientRect().top < innerHeight && video.getBoundingClientRect().bottom > 0)).toBe(true);
    }
    await page.keyboard.press("Escape");
    for (const index of [0, 1]) {
      await expect.poll(() => paused(index), `clip ${index} after the viewer`).toBe(false);
    }

    // The visitor pauses the first one: it stays paused through the viewer, and the other plays again.
    await page.locator("[data-clip-button]").first().click();
    await expect.poll(() => paused(0)).toBe(true);
    await open();
    await expect(viewer(page)).toHaveJSProperty("open", true);
    await page.keyboard.press("Escape");
    await expect(viewer(page)).not.toHaveJSProperty("open", true);
    await expect.poll(() => paused(1)).toBe(false);
    await page.waitForTimeout(600);
    expect(await paused(0)).toBe(true);
  });

  // The visitor starts a clip when only its foot shows, which is less than it takes for one to start by itself.
  // The wide window is short enough for the page to scroll until the clip is out of it, since the page ends soon after the clip.
  for (const [windowName, viewport] of [
    ["1440 x 540", { width: 1440, height: 540 }],
    ["390 x 844", { width: 390, height: 844 }],
  ] as const) {
    test(`${url} stops a clip the visitor started with little of it showing once none of it shows, at ${windowName}`, async ({ browser }) => {
      const context = await browser.newContext({ viewport });
      await keepLanguage(context);
      const quiet = await context.newPage();
      await quiet.goto(url);
      await quiet.evaluate(() => document.fonts.ready);
      const clip = quiet.locator("video[data-clip]").first();
      const button = quiet.locator("[data-clip-button]").first();
      const paused = () => clip.evaluate((video: HTMLVideoElement) => video.paused);
      // The clip's bottom edge is this share of its height down from the top of the window, so that much of it shows.
      const showing = (share: number) =>
        clip.evaluate((video, shown) => {
          const box = video.getBoundingClientRect();
          scrollTo(0, scrollY + box.bottom - box.height * shown);
        }, share);

      // Only its foot shows, a fifth of it: by itself it does not start.
      await showing(0.2);
      await quiet.waitForTimeout(700);
      expect(await paused(), "a fifth is too little to start by itself").toBe(true);

      // The visitor presses its button, of which a part is in view (a fifth of a small clip is little more than it),
      // and it plays.
      const place = (await button.boundingBox())!;
      expect(place.y + place.height).toBeGreaterThan(10);
      expect(place.y).toBeLessThan(viewport.height);
      await button.evaluate((control) => (control as HTMLElement).click());
      await expect.poll(paused).toBe(false);

      // It goes on while any of it shows.
      await showing(0.08);
      await quiet.waitForTimeout(700);
      expect(await paused(), "a tenth of it still shows").toBe(false);

      // And stops when none of it does, who ever started it.
      await showing(-0.3);
      await expect.poll(paused, { timeout: 4000 }).toBe(true);
      await quiet.waitForTimeout(1500);
      expect(await paused()).toBe(true);

      // It was the visitor's wish, so it plays again as soon as a little of it is back.
      await showing(0.2);
      await expect.poll(paused).toBe(false);
      await context.close();
    });
  }

  test(`${url} plays nothing by itself when the visitor asked for less motion, until Play`, async ({ browser }) => {
    const context = await browser.newContext({ reducedMotion: "reduce", viewport: WIDE });
    await keepLanguage(context);
    const quiet = await context.newPage();
    await quiet.goto(url);
    await quiet.evaluate(() => document.fonts.ready);
    const clips = quiet.locator("video[data-clip]");
    const buttons = quiet.locator("[data-clip-button]");
    await clips.first().scrollIntoViewIfNeeded();
    await clips.last().scrollIntoViewIfNeeded();
    await quiet.waitForTimeout(1500);
    for (const index of [0, 1]) {
      expect(await clips.nth(index).evaluate((video: HTMLVideoElement) => video.paused)).toBe(true);
      await expect(buttons.nth(index)).toHaveAccessibleName(new RegExp(`^${page_.clipPlay}`));
    }
    await buttons.first().click();
    await expect.poll(() => clips.first().evaluate((video: HTMLVideoElement) => video.paused)).toBe(false);
    await expect(buttons.first()).toHaveAccessibleName(new RegExp(`^${page_.clipPause}`));
    await context.close();
  });

  test(`${url} decodes no sound from a clip`, async ({ page, browserName }) => {
    test.skip(browserName !== "chromium", "the counters of what a clip decoded are Chromium's");
    await page.goto(url);
    const clip = page.locator("video[data-clip]").first();
    await clip.scrollIntoViewIfNeeded();
    await expect.poll(() => clip.evaluate((video: HTMLVideoElement) => video.paused)).toBe(false);
    await expect.poll(() => clip.evaluate((video: HTMLVideoElement) => video.currentTime)).toBeGreaterThan(0.8);
    const facts = await clip.evaluate((video: HTMLVideoElement) => {
      const measured = video as HTMLVideoElement & { webkitAudioDecodedByteCount?: number; webkitVideoDecodedByteCount?: number };
      return { audio: measured.webkitAudioDecodedByteCount, video: measured.webkitVideoDecodedByteCount, muted: video.muted };
    });
    expect(facts.muted).toBe(true);
    expect(facts.video, "the clip's pictures were decoded").toBeGreaterThan(0);
    expect(facts.audio, "no sound was decoded").toBe(0);
  });

  test(`${url} runs through its flow with nothing refused and no error`, async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto(url);
    await page.evaluate(() => document.fonts.ready);
    await (await filterButton(page, lang, "browser")).click();
    await openFrom(page);
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("Escape");
    await (await filterButton(page, lang, "all")).click();
    const clip = page.locator("video[data-clip]").first();
    await clip.scrollIntoViewIfNeeded();
    await expect.poll(() => clip.evaluate((video: HTMLVideoElement) => video.paused)).toBe(false);
    await page.locator("[data-clip-button]").first().click();
    await page.waitForLoadState("networkidle");
    expect(errors).toEqual([]);
  });
}

// On a phone: a tile on its own row, the filters two by two, Previous and Next under the picture, and a swipe.
async function phone(browser: Browser, lang: Lang, viewport: { width: number; height: number } = PHONE): Promise<Page> {
  const context = await browser.newContext({ viewport, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  await keepLanguage(context);
  const page = await context.newPage();
  await page.goto(address(lang, "/screenshots/"));
  await page.evaluate(() => document.fonts.ready);
  return page;
}

for (const lang of langs) {
  const text = dictionaries[lang];
  const page_ = text.screenshots;

  test.describe(`${address(lang, "/screenshots/")} on a phone`, () => {
    test("has the filters two by two and one tile in each row", async ({ browser }) => {
      const page = await phone(browser, lang);
      const boxes = await page.getByRole("group", { name: page_.filterLabel }).getByRole("button").evaluateAll((buttons) =>
        buttons.map((button) => {
          const rect = button.getBoundingClientRect();
          return { x: Math.round(rect.x), y: Math.round(rect.y), width: Math.round(rect.width), height: Math.round(rect.height) };
        }),
      );
      expect(boxes).toHaveLength(4);
      expect(boxes[0].y).toBe(boxes[1].y);
      expect(boxes[2].y).toBe(boxes[3].y);
      expect(boxes[2].y).toBeGreaterThan(boxes[0].y + 40);
      expect(boxes[0].x).toBe(boxes[2].x);
      expect(boxes[1].x).toBeGreaterThan(boxes[0].x + 100);

      const tileBoxes = await page.locator("a[data-tile]").evaluateAll((anchors) => anchors.slice(0, 3).map((anchor) => Math.round(anchor.getBoundingClientRect().x)));
      expect(new Set(tileBoxes).size).toBe(1);
      expect(tileBoxes[0]).toBe(16);
      await page.context().close();
    });

    test("puts Previous and Next under the picture, and moves with a swipe", async ({ browser, browserName }) => {
      test.skip(browserName !== "chromium", "a touch is sent through Chromium's protocol");
      const page = await phone(browser, lang);
      await tiles(page).first().tap();
      await expect(viewer(page)).toHaveJSProperty("open", true);
      const image = (await viewer(page).locator("img").boundingBox())!;
      const previous = (await viewer(page).getByRole("button", { name: page_.viewer.prev }).boundingBox())!;
      const next = (await viewer(page).getByRole("button", { name: page_.viewer.next }).boundingBox())!;
      expect(previous.y).toBeGreaterThan(image.y + image.height);
      expect(next.y).toBeGreaterThan(image.y + image.height);
      expect(next.x).toBeGreaterThan(previous.x + previous.width);

      // A swipe by a real touch: the browser must not take it for a pan.
      const touch = await page.context().newCDPSession(page);
      const drag = async (from: [number, number], to: [number, number]) => {
        await touch.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: from[0], y: from[1] }] });
        for (let step = 1; step <= 5; step += 1) {
          const x = from[0] + ((to[0] - from[0]) * step) / 5;
          const y = from[1] + ((to[1] - from[1]) * step) / 5;
          await touch.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x, y }] });
        }
        await touch.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
      };
      const middle = image.y + image.height / 2;
      await drag([300, middle], [90, middle + 6]);
      await expect.poll(async () => (await shownIn(page)).position).toBe(position(lang, 2, 18));
      await drag([90, middle], [300, middle]);
      await expect.poll(async () => (await shownIn(page)).position).toBe(position(lang, 1, 18));
      // Mostly up and down, or short: nothing moves.
      await drag([200, middle - 100], [190, middle + 120]);
      await drag([200, middle], [180, middle]);
      await page.waitForTimeout(300);
      expect((await shownIn(page)).position).toBe(position(lang, 1, 18));
      await page.context().close();
    });

    test("moves with a swipe made of pointer events, to the next and to the previous", async ({ browser }) => {
      const page = await phone(browser, lang);
      await tiles(page).first().tap();
      await expect(viewer(page)).toHaveJSProperty("open", true);
      const swipe = (from: number, to: number) =>
        page.evaluate(
          ([start, end]) => {
            const dialog = document.querySelector("#screenshot-viewer") as HTMLElement;
            const fire = (type: string, x: number) => dialog.dispatchEvent(new PointerEvent(type, { pointerType: "touch", pointerId: 7, isPrimary: true, clientX: x, clientY: 300, bubbles: true }));
            fire("pointerdown", start);
            fire("pointerup", end);
          },
          [from, to] as const,
        );
      await swipe(300, 100);
      expect((await shownIn(page)).position).toBe(position(lang, 2, 18));
      await swipe(100, 300);
      expect((await shownIn(page)).position).toBe(position(lang, 1, 18));
      await swipe(100, 300);
      expect((await shownIn(page)).position).toBe(position(lang, 18, 18));
      await page.context().close();
    });

    test("lets the visitor pinch-zoom the picture, and takes no pinch for a swipe", async ({ browser }) => {
      const page = await phone(browser, lang);
      await tiles(page).first().tap();
      await expect(viewer(page)).toHaveJSProperty("open", true);
      expect(await viewer(page).evaluate((dialog) => getComputedStyle(dialog).touchAction)).toBe("pan-y pinch-zoom");

      const touch = (type: string, id: number, x: number, primary: boolean) =>
        page.evaluate(
          ([kind, pointerId, clientX, isPrimary]) =>
            (document.querySelector("#screenshot-viewer") as HTMLElement).dispatchEvent(
              new PointerEvent(kind as string, { pointerType: "touch", pointerId: pointerId as number, isPrimary: isPrimary as boolean, clientX: clientX as number, clientY: 300, bubbles: true }),
            ),
          [type, id, x, primary] as const,
        );
      // Two fingers down side by side, and the first lifts 240 px to the left: that is a pinch, so the picture stays.
      await touch("pointerdown", 1, 300, true);
      await touch("pointerdown", 2, 340, false);
      await touch("pointerup", 1, 60, true);
      await touch("pointerup", 2, 60, false);
      expect((await shownIn(page)).position).toBe(position(lang, 1, 18));

      // A finger that is not the one that began the swipe does not end it.
      await touch("pointerdown", 3, 300, true);
      await touch("pointerup", 4, 60, false);
      expect((await shownIn(page)).position).toBe(position(lang, 1, 18));
      await touch("pointerup", 3, 60, true);
      expect((await shownIn(page)).position).toBe(position(lang, 2, 18));

      // A swipe the browser cancelled, as it does for a pan, moves nothing.
      await touch("pointerdown", 5, 300, true);
      await touch("pointercancel", 5, 300, true);
      await touch("pointerup", 5, 60, true);
      expect((await shownIn(page)).position).toBe(position(lang, 2, 18));
      await page.context().close();
    });

    // A real pinch: two touch points of the browser's own input zoom the visual viewport, and the page's pointer
    // events are not made up.
    test("while the visitor is zoomed in, a sideways drag pans the picture and moves nothing; zoomed out, a swipe moves on", async ({ browser, browserName }) => {
      test.skip(browserName !== "chromium", "a touch is sent through Chromium's protocol");
      const page = await phone(browser, lang);
      await tiles(page).first().tap();
      await expect(viewer(page)).toHaveJSProperty("open", true);
      const touch = await page.context().newCDPSession(page);
      const send = (type: "touchStart" | "touchMove" | "touchEnd", points: { x: number; y: number; id: number }[]) => touch.send("Input.dispatchTouchEvent", { type, touchPoints: points });
      const pinch = async (from: number, to: number) => {
        const at = (half: number) => [
          { x: 195 - half, y: 400, id: 1 },
          { x: 195 + half, y: 400, id: 2 },
        ];
        await send("touchStart", at(from));
        for (let step = 1; step <= 10; step += 1) {
          await send("touchMove", at(from + ((to - from) * step) / 10));
        }
        await send("touchEnd", []);
      };
      const drag = async (from: number, to: number, y: number) => {
        await send("touchStart", [{ x: from, y, id: 1 }]);
        for (let step = 1; step <= 8; step += 1) {
          await send("touchMove", [{ x: from + ((to - from) * step) / 8, y, id: 1 }]);
        }
        await send("touchEnd", []);
      };
      const visual = () => page.evaluate(() => ({ scale: visualViewport!.scale, left: visualViewport!.offsetLeft }));

      await pinch(30, 120);
      await expect.poll(async () => (await visual()).scale).toBeGreaterThan(1.5);
      // The browser may pan sideways now, and nothing here takes that for a swipe.
      await expect(viewer(page)).toHaveAttribute("data-zoomed", "");
      // The browser writes pan-x pan-y pinch-zoom as manipulation.
      expect(await viewer(page).evaluate((dialog) => getComputedStyle(dialog).touchAction)).toBe("manipulation");
      const before = (await visual()).left;
      // Towards the side that has room, since the zoom may have ended at an edge.
      await (before > 150 ? drag(120, 300, 400) : drag(300, 120, 400));
      await page.waitForTimeout(300);
      expect((await shownIn(page)).position).toBe(position(lang, 1, 18));
      expect(Math.abs((await visual()).left - before), "the visual viewport moved sideways").toBeGreaterThan(5);

      // Zoomed back out, the swipe is a swipe again.
      await pinch(120, 12);
      await expect.poll(async () => (await visual()).scale).toBeLessThan(1.02);
      await expect(viewer(page)).not.toHaveAttribute("data-zoomed");
      expect(await viewer(page).evaluate((dialog) => getComputedStyle(dialog).touchAction)).toBe("pan-y pinch-zoom");
      const image = (await viewer(page).locator("img").boundingBox())!;
      await drag(300, 90, image.y + image.height / 2);
      await expect.poll(async () => (await shownIn(page)).position).toBe(position(lang, 2, 18));
      await page.context().close();
    });

    // A brush of a second finger leaves the page zoomed by a few percent, which the eye does not see and the viewer must not take for a zoom.
    test("a zoom too slight to see leaves the swipes on, and a zoom that can be seen turns them off", async ({ browser, browserName }) => {
      test.skip(browserName !== "chromium", "a touch is sent through Chromium's protocol");
      const page = await phone(browser, lang);
      await tiles(page).first().tap();
      await expect(viewer(page)).toHaveJSProperty("open", true);
      const touch = await page.context().newCDPSession(page);
      // Two fingers whose distance goes through `spans`, half of it on each side of the middle. Chromium ignores the first
      // part of a pinch, so out to 130 and back to 99.5 leaves the page at about 1.065.
      const pinch = async (...spans: number[]) => {
        const at = (half: number) => [
          { x: 195 - half, y: 400, id: 1 },
          { x: 195 + half, y: 400, id: 2 },
        ];
        await touch.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: at(spans[0]) });
        for (let leg = 1; leg < spans.length; leg += 1) {
          for (let step = 1; step <= 10; step += 1) {
            await touch.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: at(spans[leg - 1] + ((spans[leg] - spans[leg - 1]) * step) / 10) });
          }
        }
        await touch.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
      };
      const drag = async (from: number, to: number, y: number) => {
        await touch.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: from, y, id: 1 }] });
        for (let step = 1; step <= 8; step += 1) {
          await touch.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: from + ((to - from) * step) / 8, y, id: 1 }] });
        }
        await touch.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
      };
      const scale = () => page.evaluate(() => visualViewport!.scale);
      const touchAction = () => viewer(page).evaluate((dialog) => getComputedStyle(dialog).touchAction);

      await pinch(100, 130, 99.5);
      await expect.poll(scale).toBeGreaterThan(1.03);
      expect(await scale(), "a zoom of a few percent").toBeLessThan(1.14);
      await expect(viewer(page)).not.toHaveAttribute("data-zoomed");
      expect(await touchAction()).toBe("pan-y pinch-zoom");
      const image = (await viewer(page).locator("img").boundingBox())!;
      await drag(300, 90, image.y + image.height / 2);
      await expect.poll(async () => (await shownIn(page)).position).toBe(position(lang, 2, 18));

      // Zoomed on to a size that can be seen, the sideways drag is the browser's to pan with, and moves nothing.
      await pinch(60, 120);
      await expect.poll(scale).toBeGreaterThan(1.4);
      await expect(viewer(page)).toHaveAttribute("data-zoomed", "");
      expect(await touchAction()).toBe("manipulation");
      const left = await page.evaluate(() => visualViewport!.offsetLeft);
      await (left > 150 ? drag(120, 300, 400) : drag(300, 120, 400));
      await page.waitForTimeout(300);
      expect((await shownIn(page)).position).toBe(position(lang, 2, 18));
      await page.context().close();
    });

    test("opens already zoomed in when the page was, with the sideways drag left to the browser", async ({ browser, browserName }) => {
      test.skip(browserName !== "chromium", "a touch is sent through Chromium's protocol");
      const page = await phone(browser, lang);
      const touch = await page.context().newCDPSession(page);
      await touch.send("Emulation.setPageScaleFactor", { pageScaleFactor: 2 });
      await expect.poll(() => page.evaluate(() => visualViewport!.scale)).toBe(2);
      await page.locator("a[data-tile]").first().dispatchEvent("click");
      await expect(viewer(page)).toHaveJSProperty("open", true);
      await expect(viewer(page)).toHaveAttribute("data-zoomed", "");
      await touch.send("Emulation.setPageScaleFactor", { pageScaleFactor: 1 });
      await expect(viewer(page)).not.toHaveAttribute("data-zoomed");
      await page.context().close();
    });

    // Real touches (the browser's own input, not made-up pointer events): after a fast swipe the browser must not keep a fling
    // of its own that a tap is spent on stopping, so the first tap on a button after a swipe does its work.
    test("a swipe, and then one real tap on Next, Previous or Close, each does its work at once", async ({ browser, browserName }) => {
      test.skip(browserName !== "chromium", "a touch is sent through Chromium's protocol");
      const page = await phone(browser, lang);
      await tiles(page).first().tap();
      await expect(viewer(page)).toHaveJSProperty("open", true);
      const touch = await page.context().newCDPSession(page);
      const send = (type: "touchStart" | "touchMove" | "touchEnd", points: [number, number][], timestamp?: number) =>
        touch.send("Input.dispatchTouchEvent", { type, touchPoints: points.map(([x, y], index) => ({ x, y, id: index + 1 })), timestamp });
      // 300 px in 130 ms, as a finger flicks: the events carry their own times, so how fast it was does not depend on how fast this test runs.
      const flick = async (from: number, to: number, y: number) => {
        const start = Date.now() / 1000;
        await send("touchStart", [[from, y]], start);
        for (let step = 1; step <= 10; step += 1) {
          await send("touchMove", [[from + ((to - from) * step) / 10, y + (step === 10 ? 3 : 0)]], start + step * 0.013);
        }
        await send("touchEnd", [], start + 0.14);
      };
      const centreOf = (selector: string) =>
        viewer(page).locator(selector).evaluate((element) => {
          const box = element.getBoundingClientRect();
          return [box.x + box.width / 2, box.y + box.height / 2] as [number, number];
        });
      const tap = async (at: [number, number]) => {
        await send("touchStart", [at]);
        await page.waitForTimeout(40);
        await send("touchEnd", []);
      };
      const middle = (await centreOf("img"))[1];
      const clicks = () => page.evaluate(() => (window as unknown as { taps: number }).taps);
      await page.evaluate(() => {
        (window as unknown as { taps: number }).taps = 0;
        document.addEventListener("click", () => ((window as unknown as { taps: number }).taps += 1), true);
      });

      // The swipe itself moves the picture, to the left and to the right.
      await flick(330, 30, middle);
      await expect.poll(async () => (await shownIn(page)).position).toBe(position(lang, 2, 18));
      // And one tap on Next, 0.4 s after, moves on by one: the browser did not spend it.
      await page.waitForTimeout(400);
      await tap(await centreOf(".next"));
      await expect.poll(async () => (await shownIn(page)).position).toBe(position(lang, 3, 18));
      await page.waitForTimeout(300);
      expect((await shownIn(page)).position, "one tap, one step").toBe(position(lang, 3, 18));
      expect(await clicks()).toBe(1);

      await flick(30, 330, middle);
      await expect.poll(async () => (await shownIn(page)).position).toBe(position(lang, 2, 18));
      await page.waitForTimeout(400);
      await tap(await centreOf(".prev"));
      await expect.poll(async () => (await shownIn(page)).position).toBe(position(lang, 1, 18));
      await page.waitForTimeout(300);
      expect((await shownIn(page)).position, "one tap, one step").toBe(position(lang, 1, 18));

      await flick(330, 30, middle);
      await expect.poll(async () => (await shownIn(page)).position).toBe(position(lang, 2, 18));
      await page.waitForTimeout(400);
      await tap(await centreOf(".close"));
      await expect(viewer(page)).not.toHaveJSProperty("open", true);
      await page.context().close();
    });

    test("an up-and-down drag still scrolls the viewer in a short window", async ({ browser, browserName }) => {
      test.skip(browserName !== "chromium", "a touch is sent through Chromium's protocol");
      const page = await phone(browser, lang, { width: 568, height: 320 });
      await tiles(page).first().tap();
      await expect(viewer(page)).toHaveJSProperty("open", true);
      await expect.poll(() => viewer(page).locator("img").evaluate((image: HTMLImageElement) => image.complete && image.naturalWidth > 0 && !image.classList.contains("pending"))).toBe(true);
      expect(await viewer(page).evaluate((dialog) => dialog.scrollHeight > dialog.clientHeight)).toBe(true);
      const touch = await page.context().newCDPSession(page);
      const send = (type: "touchStart" | "touchMove" | "touchEnd", x: number, y: number) =>
        touch.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y, id: 1 }] });
      await send("touchStart", 284, 280);
      for (let step = 1; step <= 10; step += 1) {
        await send("touchMove", 284 + (step % 2), 280 - step * 20);
        await page.waitForTimeout(13);
      }
      await send("touchEnd", 284, 80);
      await expect.poll(() => viewer(page).evaluate((dialog) => dialog.scrollTop)).toBeGreaterThan(20);
      // Mostly up and down is no swipe: the picture stays.
      expect((await shownIn(page)).position).toBe(position(lang, 1, 18));
      await page.context().close();
    });

    test("does not scroll sideways with the viewer open at 360 px", async ({ browser }) => {
      const page = await phone(browser, lang, { width: 360, height: 740 });
      await (await filterButton(page, lang, "terminal")).tap();
      await tiles(page).first().tap();
      await expect(viewer(page)).toHaveJSProperty("open", true);
      const overflow = await page.evaluate(() => {
        const dialog = document.querySelector("#screenshot-viewer") as HTMLElement;
        return { page: document.documentElement.scrollWidth, width: document.documentElement.clientWidth, dialog: dialog.scrollWidth, dialogWidth: dialog.clientWidth };
      });
      expect(overflow.page).toBeLessThanOrEqual(overflow.width);
      expect(overflow.dialog).toBeLessThanOrEqual(overflow.dialogWidth);
      await page.context().close();
    });
  });
}

// The viewer in windows of every shape: its three buttons never lie on its text or its picture, nothing is out of
// reach above the top of what scrolls, and the picture and the caption can both be reached by scrolling the dialog.
interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

const touches = (a: Rect, b: Rect) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

const windows = [
  ["1440 x 900", { width: 1440, height: 900 }],
  ["390 x 844", { width: 390, height: 844 }],
  ["568 x 320, a phone on its side", { width: 568, height: 320 }],
  ["480 x 320", { width: 480, height: 320 }],
  ["667 x 375, wide and short", { width: 667, height: 375 }],
  ["320 x 568, a small phone", { width: 320, height: 568 }],
] as const;

for (const lang of langs) {
  const page_ = dictionaries[lang].screenshots;
  for (const [name, viewport] of windows) {
    test(`${address(lang, "/screenshots/")}: the viewer's buttons clear its text and picture, and all of it can be reached, at ${name}`, async ({ browser }) => {
      const page = await phone(browser, lang, viewport);
      await tiles(page).first().tap();
      await expect(viewer(page)).toHaveJSProperty("open", true);
      await expect.poll(() => viewer(page).locator("img").evaluate((image: HTMLImageElement) => image.complete && image.naturalWidth > 0 && !image.classList.contains("pending"))).toBe(true);

      const layout = () =>
        viewer(page).evaluate((dialog) => {
          const rect = (element: Element): Rect => {
            const box = element.getBoundingClientRect();
            return { x: box.x, y: box.y, width: box.width, height: box.height };
          };
          const part = (selector: string) => dialog.querySelector(selector) as Element;
          return {
            scrollTop: dialog.scrollTop,
            scrollHeight: dialog.scrollHeight,
            clientHeight: dialog.clientHeight,
            figure: rect(part(".figure")),
            picture: rect(part("img")),
            caption: rect(part("figcaption")),
            text: [...dialog.querySelectorAll("figcaption span")].map(rect),
            buttons: ["close", "prev", "next"].map((which) => ({ which, ...rect(part(`.${which}`)) })),
          };
        });

      const check = (where: string, at: Awaited<ReturnType<typeof layout>>) => {
        for (const button of at.buttons) {
          expect(Math.min(button.width, button.height), `${button.which} ${where}`).toBeGreaterThanOrEqual(44);
          for (const [index, text] of at.text.entries()) {
            expect(touches(button, text), `${button.which} on the caption's text ${index + 1} ${where}`).toBe(false);
          }
          expect(touches(button, at.picture), `${button.which} on the picture ${where}`).toBe(false);
        }
      };

      // Each of the 18 pictures in turn, with its own caption, which is longer in some and in the other language.
      for (let index = 0; index < 18; index += 1) {
        const which = `picture ${index + 1}`;
        if (index > 0) {
          await viewer(page).getByRole("button", { name: page_.viewer.next }).tap();
          await expect.poll(() => viewer(page).locator("img").evaluate((image: HTMLImageElement) => image.complete && image.naturalWidth > 0 && !image.classList.contains("pending"))).toBe(true);
        }
        await viewer(page).evaluate((dialog) => {
          dialog.scrollTop = 0;
        });

        // As it opens: nothing above the top, and the picture and its buttons clear of one another.
        const top = await layout();
        expect(top.figure.y, `the figure's top, ${which}`).toBeGreaterThanOrEqual(0);
        expect(top.picture.y, `the picture's top, ${which}`).toBeGreaterThanOrEqual(0);
        expect(top.picture.height, `the whole picture fits in the window, ${which}`).toBeLessThanOrEqual(top.clientHeight);
        check(`at the top, ${which}`, top);

        // Scrolled to the end: the whole caption is there, and the buttons are still clear of it.
        await viewer(page).evaluate((dialog) => {
          dialog.scrollTop = dialog.scrollHeight;
        });
        const end = await layout();
        expect(end.caption.y + end.caption.height, `the caption's foot, ${which}`).toBeLessThanOrEqual(end.clientHeight + 0.5);
        expect(end.caption.y, `the caption's top, ${which}`).toBeGreaterThanOrEqual(0);
        check(`at the end, ${which}`, end);
      }
      await page.context().close();
    });
  }
}

// Every control is at least 44 px high, wide and on a phone, with the viewer open too.
for (const [name, viewport] of [
  ["wide", WIDE],
  ["phone", PHONE],
] as const) {
  for (const lang of langs) {
    test(`${address(lang, "/screenshots/")}: every filter, tile, button of a clip and button of the viewer is 44 px high, ${name}`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await page.goto(address(lang, "/screenshots/"));
      await page.evaluate(() => document.fonts.ready);
      const heights = (selector: string) =>
        page.evaluate(
          (find) =>
            [...document.querySelectorAll<HTMLElement>(find)]
              .filter((element) => element.getClientRects().length > 0)
              .map((element) => ({ what: `${element.tagName.toLowerCase()} "${(element.textContent ?? "").trim().slice(0, 30)}"`, width: element.getBoundingClientRect().width, height: element.getBoundingClientRect().height })),
          selector,
        );

      const closed = await heights(".filters button, a[data-tile], [data-clip-button]");
      expect(closed.filter((target) => target.height < 44 || target.width < 44)).toEqual([]);
      expect(closed.length).toBeGreaterThanOrEqual(4 + 18 + 2);

      await tiles(page).first().click();
      const open = await heights("#screenshot-viewer button");
      expect(open).toHaveLength(3);
      expect(open.filter((target) => target.height < 44 || target.width < 44)).toEqual([]);
    });
  }
}
