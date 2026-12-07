import { en } from "../../src/i18n/en";
import { formatDate, formatSize } from "../../src/i18n/format";
import { ro } from "../../src/i18n/ro";
import { WIDE } from "./support/mockup";
import { platforms, stubPlatform, type PlatformName } from "./support/platform";
import { address, expect, langs, test } from "./support/site";
import type { Locator, Page } from "@playwright/test";

// The expected text is the dictionaries'; the files are the release's, which the page was built
// from, so what is checked is that the page is consistent and has the right kind of file for each
// system. That they are the latest release's is tools/check_downloads.mjs's job.
const dictionaries = { en, ro };
const GAME = "https://whist.akdscloud.eu";

type Client = "desktop" | "terminal";
type System = "windows" | "linux" | "macos";

/** The end of each system's file names, and the key of the dictionary's start line. */
const files = {
  desktop: { windows: ["-windows.zip"], linux: ["-linux-x86_64.AppImage", "-linux.tar.gz"], macos: ["-macos.tar.gz"] },
  terminal: { windows: ["-windows.exe"], linux: ["-linux"], macos: ["-macos"] },
} as const;

const card = (page: Page, client: Client) => page.locator(`li[data-client="${client}"]`);

interface Shown {
  key: string;
  label: string;
  href: string;
  data: { file: string; size: string; sha256: string | null };
  file: string;
  size: string;
  sha: string | null;
  start: string;
  panel: Locator;
}

/** What a card shows: the one panel that is visible, which must be exactly one. */
async function shown(target: Locator): Promise<Shown> {
  const panel = target.locator(".download:visible");
  await expect(panel).toHaveCount(1);
  const button = panel.locator("a.button, .pill a.main").first();
  const sha = panel.locator("dd.sha");
  return {
    key: (await panel.getAttribute("data-panel")) ?? "",
    label: ((await button.innerText()) ?? "").replace(/\s+/g, " ").trim(),
    href: (await button.getAttribute("href")) ?? "",
    data: { file: (await button.getAttribute("data-file")) ?? "", size: (await button.getAttribute("data-size")) ?? "", sha256: await button.getAttribute("data-sha256") },
    file: (await panel.locator("dd.file .name").textContent()) ?? "",
    size: ((await panel.locator("dd.file .size").textContent()) ?? "").replace(/^\s*·\s*/, ""),
    sha: (await sha.count()) > 0 ? await sha.textContent() : null,
    start: ((await panel.locator("dl.facts dd").last().textContent()) ?? "").trim(),
    panel,
  };
}

const label = (lang: "en" | "ro", system: System) => {
  const text = dictionaries[lang].downloads;
  return text.downloadFor.replace("{os}", text.os[system]) + (system === "macos" ? ` ${text.experimental}` : "");
};

const startOf = (lang: "en" | "ro", client: Client, system: System, suffix = "") => {
  const text = dictionaries[lang].downloads;
  if (client === "terminal") {
    return text.terminal.starts[system];
  }
  return text.desktop.starts[system === "linux" ? (suffix.endsWith(".AppImage") ? "appimage" : "tarball") : system];
};

/** That a panel is the right kind of file, consistent with itself and with the release's repository. */
async function expectFile(lang: "en" | "ro", client: Client, system: System, suffix: string, on: Shown): Promise<void> {
  expect(on.href.startsWith(`https://github.com/conectionist/romanian_whist_${client}/releases/download/`), on.href).toBe(true);
  expect(on.href.endsWith(suffix), `${on.href} ends with ${suffix}`).toBe(true);
  expect(on.file).toBe(on.href.split("/").pop());
  expect(on.data.file).toBe(on.file);
  expect(on.size).toBe(formatSize(Number(on.data.size), lang));
  expect(on.sha).toBe(on.data.sha256);
  if (on.sha !== null) {
    expect(on.sha).toMatch(/^[0-9a-f]{64}$/);
  }
  expect(on.start).toBe(startOf(lang, client, system, suffix));
}

const pressedOf = async (target: Locator) =>
  target.locator(".seg").evaluateAll((buttons) => buttons.filter((button) => button.getAttribute("aria-pressed") === "true").map((button) => button.getAttribute("data-system")));

const heightOf = async (target: Locator) => (await target.boundingBox())?.height ?? 0;

for (const lang of langs) {
  const text = dictionaries[lang];
  const page_ = text.downloads;
  const url = address(lang, "/downloads/");

  test.describe(url, () => {
    test.beforeEach(async ({ context, page }) => {
      // The mock-up starts on Windows, and the tests run on Linux.
      await stubPlatform(context, "windows");
      await page.goto(url);
      await page.evaluate(() => document.fonts.ready);
    });

    test("has the title, the tagline and four cards in order, with the release's version and day on the two that have one", async ({ page }) => {
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(page_.title);
      await expect(page.locator(".page-tagline")).toHaveText(page_.subtitle);
      const cards = page.getByRole("region", { name: page_.versionsLabel }).getByRole("listitem");
      await expect(cards.getByRole("heading", { level: 2 })).toHaveText([text.clients.desktop, text.clients.terminal, text.clients.browser, page_.android.title]);
      for (const client of ["desktop", "terminal"] as const) {
        const on = card(page, client);
        await expect(on).toHaveAttribute("data-release-source", /^(live|fallback)$/);
        await expect(on.getByRole("heading", { level: 2 })).toHaveText(text.clients[client]);
        await expect(on.getByText(page_[client].line, { exact: true })).toBeVisible();
        const badge = on.locator(".badge");
        const tag = await badge.locator("span").textContent();
        expect(tag).toMatch(/^v\d+\.\d+\.\d+$/);
        const iso = await badge.locator("time").getAttribute("datetime");
        expect(Number.isNaN(Date.parse(iso ?? ""))).toBe(false);
        await expect(badge).toHaveText(`${tag} · ${formatDate(iso ?? "", lang)}`);
        // The files are of the release the badge names.
        expect((await shown(on)).file).toContain((tag ?? "").slice(1));
      }
    });

    test("the Desktop and Terminal pictures are this language's, sized, with their alt texts", async ({ page }) => {
      const desktop = card(page, "desktop").getByRole("img", { name: page_.desktop.alt });
      await expect(desktop).toHaveAttribute("src", new RegExp(`/desktop-${lang === "en" ? "" : "ro-"}bidding\\.`));
      const terminal = card(page, "terminal").getByRole("img", { name: page_.terminal.alt });
      await expect(terminal).toHaveAttribute("src", /\/terminal-your-turn\./);
      for (const picture of [desktop, terminal]) {
        await expect(picture).toHaveAttribute("width", /^\d+$/);
        await expect(picture).toHaveAttribute("height", /^\d+$/);
        await expect(picture).toHaveAttribute("loading", "eager");
      }
      const types = await card(page, "desktop").locator("picture source").evaluateAll((sources) => sources.map((source) => source.getAttribute("type")));
      expect(types).toEqual(["image/avif", "image/webp"]);
    });

    test("starts each switch on Windows, and picking changes one card's button, file and start line", async ({ page }) => {
      for (const client of ["desktop", "terminal"] as const) {
        const on = card(page, client);
        expect(await pressedOf(on)).toEqual(["windows"]);
        const first = await shown(on);
        expect(first.key).toBe("windows");
        expect(first.label).toBe(label(lang, "windows"));
        await expectFile(lang, client, "windows", files[client].windows[0], first);
      }

      const desktop = card(page, "desktop");
      const terminal = card(page, "terminal");
      const group = desktop.getByRole("group", { name: page_.desktop.osLabel });
      await expect(group.getByRole("button")).toHaveText([page_.os.windows, page_.os.linux, page_.os.macos]);
      await expect(terminal.getByRole("group", { name: page_.terminal.osLabel })).toBeVisible();

      for (const system of ["linux", "macos", "windows"] as const) {
        await group.getByRole("button", { name: page_.os[system], exact: true }).click();
        expect(await pressedOf(desktop)).toEqual([system]);
        const on = await shown(desktop);
        expect(on.key).toBe(system);
        expect(on.label).toBe(label(lang, system));
        await expectFile(lang, "desktop", system, files.desktop[system][0], on);
        // The other card did not move.
        expect(await pressedOf(terminal)).toEqual(["windows"]);
        expect((await shown(terminal)).key).toBe("windows");
      }

      for (const system of ["macos", "linux"] as const) {
        await terminal.getByRole("group", { name: page_.terminal.osLabel }).getByRole("button", { name: page_.os[system], exact: true }).click();
        expect(await pressedOf(terminal)).toEqual([system]);
        const on = await shown(terminal);
        expect(on.label).toBe(label(lang, system));
        await expectFile(lang, "terminal", system, files.terminal[system][0], on);
        expect((await shown(desktop)).key).toBe("windows");
      }
    });

    test("shows the warning and the experimental button for macOS, on both cards", async ({ page }) => {
      for (const client of ["desktop", "terminal"] as const) {
        const on = card(page, client);
        await expect(on.getByRole("note")).toHaveCount(0);
        await on.getByRole("button", { name: page_.os.macos, exact: true }).click();
        const note = on.getByRole("note");
        await expect(note).toHaveCount(1);
        await expect(note).toContainText(page_.macTitle);
        await expect(note).toContainText(page_[client].mac);
        await expect(on.getByRole("link", { name: label(lang, "macos") })).toHaveCount(1);
        await on.getByRole("button", { name: page_.os.windows, exact: true }).click();
        await expect(on.getByRole("note")).toHaveCount(0);
      }
    });

    test("has a split button on Linux for the desktop client only, whose button downloads the AppImage", async ({ page }) => {
      await expect(page.locator(".arrow:visible")).toHaveCount(0);
      const desktop = card(page, "desktop");
      await desktop.getByRole("button", { name: page_.os.linux, exact: true }).click();
      const on = await shown(desktop);
      expect(on.label).toBe(label(lang, "linux"));
      await expectFile(lang, "desktop", "linux", ".AppImage", on);
      const arrow = on.panel.getByRole("button", { name: page_.otherDownloads.replace("{os}", page_.os.linux) });
      await expect(arrow).toBeVisible();
      await expect(arrow).toHaveAttribute("aria-expanded", "false");
      const list = page.locator(`#${await arrow.getAttribute("aria-controls")}`);
      await expect(list).toBeHidden();
      await expect(page.locator(".arrow:visible")).toHaveCount(1);

      // No other button of any card is split.
      await card(page, "terminal").getByRole("button", { name: page_.os.linux, exact: true }).click();
      await expect(card(page, "terminal").locator(".arrow:visible")).toHaveCount(0);
      expect((await shown(card(page, "terminal"))).label).toBe(label(lang, "linux"));
    });

    test("lists the AppImage, then the tarball, with their sizes; picking one downloads it and the card describes it", async ({ context, page, browserName }) => {
      test.skip(browserName === "webkit", "Playwright's WebKit reports no download for an answer that the test itself gives");
      // A download is answered by the browser's own download, so that the page stays where it is.
      await context.route("https://github.com/**", (route) =>
        route.fulfill({ status: 200, headers: { "content-disposition": "attachment; filename=file", "content-type": "application/octet-stream" }, body: "x" }),
      );
      const desktop = card(page, "desktop");
      await desktop.getByRole("button", { name: page_.os.linux, exact: true }).click();
      let on = await shown(desktop);
      const appImage = on.href;
      const arrow = on.panel.getByRole("button", { name: page_.otherDownloads.replace("{os}", page_.os.linux) });
      await arrow.click();
      await expect(arrow).toHaveAttribute("aria-expanded", "true");
      const list = page.locator(`#${await arrow.getAttribute("aria-controls")}`);
      await expect(list).toBeVisible();
      const rows = list.getByRole("link");
      await expect(rows).toHaveCount(2);
      const hrefs = await rows.evaluateAll((links) => links.map((link) => link.getAttribute("href")));
      expect(hrefs[0]).toBe(appImage);
      expect(hrefs[1]?.endsWith("-linux.tar.gz")).toBe(true);
      const sizes = await rows.evaluateAll((links) => links.map((link) => link.getAttribute("data-size")));
      await expect(rows.nth(0)).toHaveText(`${page_.formats.appimage}${formatSize(Number(sizes[0]), lang)}`);
      await expect(rows.nth(1)).toHaveText(`${page_.formats.tarball}${formatSize(Number(sizes[1]), lang)}`);
      await expect(rows.nth(0)).toHaveAttribute("aria-current", "true");

      const download = page.waitForEvent("download");
      await rows.nth(1).click();
      expect((await download).url()).toBe(hrefs[1]);
      await expect(list).toBeHidden();

      on = await shown(desktop);
      expect(on.key).toBe("linux-2");
      expect(on.href).toBe(hrefs[1]);
      await expectFile(lang, "desktop", "linux", "-linux.tar.gz", on);
      expect(on.label).toBe(`${label(lang, "linux")} · ${page_.formats.tarball}`);
      expect(await pressedOf(desktop)).toEqual(["linux"]);
      // The keyboard goes on from the new panel's arrow, which is a split button too.
      const next = on.panel.getByRole("button", { name: page_.otherDownloads.replace("{os}", page_.os.linux) });
      await expect(next).toBeFocused();
      await next.click();
      const back = page.locator(`#${await next.getAttribute("aria-controls")}`).getByRole("link").first();
      await expect(back).toHaveAttribute("href", appImage);
      await expect(page.locator(`#${await next.getAttribute("aria-controls")}`).getByRole("link").nth(1)).toHaveAttribute("aria-current", "true");

      const again = page.waitForEvent("download");
      await back.click();
      await again;
      on = await shown(desktop);
      expect(on.key).toBe("linux");
      expect(on.href).toBe(appImage);
      expect(on.label).toBe(label(lang, "linux"));

      // Picking another system and coming back to Linux gives the AppImage.
      await desktop.getByRole("button", { name: page_.os.windows, exact: true }).click();
      await desktop.getByRole("button", { name: page_.os.linux, exact: true }).click();
      expect((await shown(desktop)).key).toBe("linux");
    });

    test("opens the list with the keyboard and closes it with Escape, a click elsewhere or focus leaving it", async ({ page }) => {
      const desktop = card(page, "desktop");
      await desktop.getByRole("button", { name: page_.os.linux, exact: true }).click();
      const on = await shown(desktop);
      const arrow = on.panel.getByRole("button", { name: page_.otherDownloads.replace("{os}", page_.os.linux) });
      const list = page.locator(`#${await arrow.getAttribute("aria-controls")}`);

      await arrow.focus();
      await page.keyboard.press("Enter");
      await expect(list).toBeVisible();
      await page.keyboard.press("Tab");
      await expect(list.getByRole("link").first()).toBeFocused();
      await page.keyboard.press("Escape");
      await expect(list).toBeHidden();
      await expect(arrow).toBeFocused();
      await expect(arrow).toHaveAttribute("aria-expanded", "false");

      await page.keyboard.press("Space");
      await expect(list).toBeVisible();
      await page.keyboard.press("Tab");
      await page.keyboard.press("Tab");
      await expect(list.getByRole("link").nth(1)).toBeFocused();
      await page.keyboard.press("Tab");
      await expect(list).toBeHidden();

      await arrow.click();
      await expect(list).toBeVisible();
      await page.getByRole("heading", { level: 1 }).click();
      await expect(list).toBeHidden();

      await arrow.click();
      await expect(list).toBeVisible();
      await arrow.click();
      await expect(list).toBeHidden();
    });

    test("does not clip the list, even where it hangs over the card's edge", async ({ page }) => {
      const desktop = card(page, "desktop");
      await desktop.getByRole("button", { name: page_.os.linux, exact: true }).click();
      const on = await shown(desktop);
      const arrow = on.panel.getByRole("button", { name: page_.otherDownloads.replace("{os}", page_.os.linux) });
      await arrow.click();
      const list = page.locator(`#${await arrow.getAttribute("aria-controls")}`);
      await expect(list).toBeVisible();
      // elementFromPoint sees only what is in the window.
      await list.scrollIntoViewIfNeeded();
      expect(await desktop.evaluate((element) => getComputedStyle(element).overflow)).toBe("visible");

      // Every row is the topmost thing at its corners and its middle: nothing cuts it, and nothing covers it.
      const seen = await list.getByRole("link").evaluateAll((links) =>
        links.map((link) => {
          const box = link.getBoundingClientRect();
          return [
            [box.left + 4, box.top + 4],
            [box.right - 4, box.bottom - 4],
            [box.left + box.width / 2, box.top + box.height / 2],
          ].map(([x, y]) => link.contains(document.elementFromPoint(x, y)));
        }),
      );
      expect(seen).toEqual([
        [true, true, true],
        [true, true, true],
      ]);

      // Made to hang: pushed past the card's foot, over the card below, the list still shows whole.
      await list.evaluate((element) => {
        element.style.top = "700px";
      });
      await list.scrollIntoViewIfNeeded();
      const box = (await list.boundingBox())!;
      const cardBox = (await desktop.boundingBox())!;
      expect(box.y).toBeGreaterThan(cardBox.y + cardBox.height);
      const hangs = await list.getByRole("link").evaluateAll((links) =>
        links.map((link) => {
          const rect = link.getBoundingClientRect();
          return link.contains(document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2));
        }),
      );
      expect(hangs).toEqual([true, true]);
    });

    test("the Browser card has its picture, its line and an outline button to the game", async ({ page }) => {
      const on = page.locator("li", { has: page.getByRole("heading", { level: 2, name: text.clients.browser }) });
      await expect(on.locator(".badge")).toHaveText(page_.browser.badge);
      await expect(on.getByText(page_.browser.line, { exact: true })).toBeVisible();
      await expect(on.getByText(page_.browser.more, { exact: true })).toBeVisible();
      const picture = on.getByRole("img", { name: page_.browser.alt });
      await expect(picture).toHaveAttribute("src", /\/browser-sheet-online\./);
      await expect(picture).toHaveAttribute("loading", "lazy");
      const button = on.getByRole("link", { name: page_.browser.play });
      await expect(button).toHaveAttribute("href", GAME);
      await expect(on.getByRole("link")).toHaveCount(1);
      expect(await heightOf(button)).toBeGreaterThanOrEqual(44);
    });

    test("the Android card says it is coming and links to nothing", async ({ page }) => {
      const on = page.locator("li", { has: page.getByRole("heading", { level: 2, name: page_.android.title }) });
      await expect(on.getByRole("link")).toHaveCount(0);
      await expect(on.getByRole("button")).toHaveCount(0);
      const soon = on.getByText(page_.android.comingSoon, { exact: true });
      await expect(soon).toBeVisible();
      expect(await soon.evaluate((element) => element.tagName)).toBe("SPAN");
      // The phone and its two cards are decoration.
      await expect(on.locator("[aria-hidden='true'] img")).toHaveCount(2);
      await expect(on.getByRole("img")).toHaveCount(0);
      await expect(on.locator(".badge")).toHaveCount(0);
    });

    test("the notes link to both releases pages, and the motto is the footer's", async ({ page }) => {
      const notes = page.getByRole("region", { name: page_.notesLabel });
      await expect(notes.getByText(page_.notes.unsigned, { exact: true })).toBeVisible();
      const desktop = notes.getByRole("link", { name: page_.notes.olderDesktop });
      const terminal = notes.getByRole("link", { name: page_.notes.olderTerminal });
      await expect(desktop).toHaveAttribute("href", "https://github.com/conectionist/romanian_whist_desktop/releases");
      await expect(terminal).toHaveAttribute("href", "https://github.com/conectionist/romanian_whist_terminal/releases");
      await expect(notes.getByRole("link")).toHaveCount(2);
      for (const link of [desktop, terminal]) {
        expect(await heightOf(link)).toBeGreaterThanOrEqual(44);
      }
      const motto = page.getByRole("region", { name: page_.mottoLabel });
      await expect(motto.getByText(text.footer.motto, { exact: true })).toBeVisible();
      await expect(motto.getByRole("img")).toHaveCount(0);
    });

    test("every control is 44 px high, and the arrow 44 px wide", async ({ page }) => {
      for (const client of ["desktop", "terminal"] as const) {
        const on = card(page, client);
        for (const button of await on.getByRole("group").getByRole("button").all()) {
          expect(await heightOf(button)).toBeGreaterThanOrEqual(44);
        }
        for (const system of ["windows", "linux", "macos"] as const) {
          await on.getByRole("button", { name: page_.os[system], exact: true }).click();
          expect(await heightOf((await shown(on)).panel.locator("a.button, .pill a.main").first())).toBeGreaterThanOrEqual(44);
        }
      }
      const desktop = card(page, "desktop");
      await desktop.getByRole("button", { name: page_.os.linux, exact: true }).click();
      const arrow = (await shown(desktop)).panel.getByRole("button", { name: page_.otherDownloads.replace("{os}", page_.os.linux) });
      const box = (await arrow.boundingBox())!;
      expect(box.height).toBeGreaterThanOrEqual(44);
      expect(box.width).toBeGreaterThanOrEqual(44);
      await arrow.click();
      for (const row of await desktop.locator("[data-split-list]:visible a").all()) {
        expect(await heightOf(row)).toBeGreaterThanOrEqual(44);
      }
    });

    for (const width of [390, 560]) {
      test(`is one column at ${width} px`, async ({ page }) => {
        await page.setViewportSize({ width, height: 900 });
        const boxes = await page.locator(".cards > li").evaluateAll((items) => items.map((item) => ({ x: Math.round(item.getBoundingClientRect().x), width: Math.round(item.getBoundingClientRect().width), y: item.getBoundingClientRect().y })));
        expect(boxes).toHaveLength(4);
        expect(new Set(boxes.map((box) => box.x)).size, "the same left edge").toBe(1);
        expect(new Set(boxes.map((box) => box.width)).size, "the same width").toBe(1);
        expect(boxes.map((box) => box.y)).toEqual([...boxes.map((box) => box.y)].sort((a, b) => a - b));
        const notes = await page.locator(".note").evaluateAll((items) => items.map((item) => Math.round(item.getBoundingClientRect().x)));
        expect(new Set(notes).size).toBe(1);
      });
    }

    test("is two by two at 1440 px", async ({ page }) => {
      await page.setViewportSize(WIDE);
      const boxes = await page.locator(".cards > li").evaluateAll((items) => items.map((item) => ({ x: Math.round(item.getBoundingClientRect().x), y: Math.round(item.getBoundingClientRect().y), height: Math.round(item.getBoundingClientRect().height) })));
      expect(new Set(boxes.map((box) => box.x)).size).toBe(2);
      expect(boxes[0].y).toBe(boxes[1].y);
      expect(boxes[2].y).toBe(boxes[3].y);
      expect(boxes[2].y).toBeGreaterThan(boxes[0].y);
      // A card is as tall as the one beside it.
      expect(boxes[0].height).toBe(boxes[1].height);
      expect(boxes[2].height).toBe(boxes[3].height);
    });

    test("does not scroll sideways at 360 px with macOS picked on both cards, or with the list open", async ({ page }) => {
      await page.setViewportSize({ width: 360, height: 740 });
      const overflow = () =>
        page.evaluate(() => {
          const width = document.documentElement.clientWidth;
          const wide = [...document.querySelectorAll<HTMLElement>("main *")]
            .filter((element) => element.getClientRects().length > 0 && !element.closest("svg, .visually-hidden"))
            .filter((element) => element.getBoundingClientRect().right > width + 0.5 || element.getBoundingClientRect().left < -0.5)
            .map((element) => `${element.tagName.toLowerCase()}.${element.className}`);
          return { scroll: document.documentElement.scrollWidth, width, wide };
        });
      for (const client of ["desktop", "terminal"] as const) {
        await card(page, client).getByRole("button", { name: page_.os.macos, exact: true }).click();
      }
      const mac = await overflow();
      expect(mac.scroll).toBeLessThanOrEqual(mac.width);
      expect(mac.wide).toEqual([]);

      await card(page, "desktop").getByRole("button", { name: page_.os.linux, exact: true }).click();
      await card(page, "desktop").getByRole("button", { name: page_.otherDownloads.replace("{os}", page_.os.linux) }).click();
      const open = await overflow();
      expect(open.scroll).toBeLessThanOrEqual(open.width);
      expect(open.wide).toEqual([]);
    });
  });

  test.describe(`${url} with JavaScript off`, () => {
    test.use({ javaScriptEnabled: false });

    test("lists every file with its own button and start line, and the macOS warning, and shows no switch or arrow", async ({ page }) => {
      await page.goto(url);
      await expect(page.locator("html")).not.toHaveAttribute("data-os", /.*/);
      await expect(page.locator(".switch")).toHaveCount(2);
      await expect(page.locator(".switch:visible")).toHaveCount(0);
      await expect(page.locator(".arrow")).toHaveCount(2);
      await expect(page.locator(".arrow:visible")).toHaveCount(0);
      await expect(page.locator("[data-split-list]:visible")).toHaveCount(0);

      const expected = {
        desktop: [
          ["windows", `${label(lang, "windows")}`, "-windows.zip"],
          ["linux", `${label(lang, "linux")} · ${page_.formats.appimage}`, "-linux-x86_64.AppImage"],
          ["linux-2", `${label(lang, "linux")} · ${page_.formats.tarball}`, "-linux.tar.gz"],
          ["macos", label(lang, "macos"), "-macos.tar.gz"],
        ],
        terminal: [
          ["windows", label(lang, "windows"), "-windows.exe"],
          ["linux", label(lang, "linux"), "-linux"],
          ["macos", label(lang, "macos"), "-macos"],
        ],
      } as const;
      for (const client of ["desktop", "terminal"] as const) {
        const on = card(page, client);
        const panels = on.locator(".download");
        await expect(panels).toHaveCount(expected[client].length);
        for (const [index, [key, name, suffix]] of expected[client].entries()) {
          const panel = panels.nth(index);
          await expect(panel).toBeVisible();
          await expect(panel).toHaveAttribute("data-panel", key);
          const button = panel.locator("a.button, .pill a.main").first();
          await expect(button).toHaveText(name);
          expect(await button.getAttribute("href")).toMatch(new RegExp(`^https://github\\.com/conectionist/romanian_whist_${client}/releases/download/.*${suffix.replace(/\./g, "\\.")}$`));
          const system = key.split("-")[0] as System;
          await expect(panel.locator("dl.facts dd").last()).toHaveText(startOf(lang, client, system, suffix));
          await expect(panel.locator("dd.file .name")).toContainText(suffix);
        }
        // The one warning, in the macOS file's panel.
        await expect(on.getByRole("note")).toHaveCount(1);
        await expect(panels.last().getByRole("note")).toContainText(page_[client].mac);
      }
    });
  });
}

// Each start, by the system the browser names: the pages start on Linux for Linux and on Windows for all the rest.
const starts: [PlatformName, System][] = [
  ["windows", "windows"],
  ["linux", "linux"],
  ["macos", "windows"],
  ["ipad", "windows"],
  ["android", "windows"],
  ["unknown", "windows"],
];

for (const [name, start] of starts) {
  test(`starts on ${start} for ${name}, on both cards and in both languages, with the page drawn once`, async ({ context, page }) => {
    await stubPlatform(context, name);
    expect(platforms[name]).toBeDefined();
    for (const lang of langs) {
      await page.goto(address(lang, "/downloads/"));
      await expect(page.locator("html")).toHaveAttribute("data-os", start);
      for (const client of ["desktop", "terminal"] as const) {
        const on = card(page, client);
        expect(await pressedOf(on)).toEqual([start]);
        expect((await shown(on)).key).toBe(start);
        await expect(on.getByRole("note")).toHaveCount(0);
      }
    }
  });
}

test("a page before its card script has run follows the system alone: one panel, the right one pressed", async ({ context, page }) => {
  await stubPlatform(context, "linux");
  // Without os-switch.ts the page is what CSS makes of data-os.
  await page.route("**/*.js", (route) => (route.request().url().includes("Downloads.astro") ? route.abort() : route.continue()));
  await page.goto(address("en", "/downloads/"));
  for (const client of ["desktop", "terminal"] as const) {
    const panels = card(page, client).locator(".download:visible");
    await expect(panels).toHaveCount(1);
    await expect(panels).toHaveAttribute("data-panel", "linux");
    await expect(card(page, client).locator('.seg[data-system="linux"]')).toHaveCSS("color", "rgb(248, 225, 160)");
    await expect(card(page, client).locator('.seg[data-system="windows"]')).not.toHaveCSS("color", "rgb(248, 225, 160)");
  }
});
