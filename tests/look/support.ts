import { mkdirSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import type { Browser, Page } from "@playwright/test";
import { PHONE, WIDE, mockupHeights, setPageHeight } from "../e2e/support/mockup";
import { clipToView, type Box, type View } from "../e2e/support/contrast";
import { stubPlatform, type PlatformName } from "../e2e/support/platform";
import { address, keepLanguage, pages, type Lang, type PageId } from "../e2e/support/site";

/** The folder the pictures go in: one for each phase, so a phase's can be set beside the last one's. */
export const PHASE = "phase-6";

export const root = fileURLToPath(new URL("../..", import.meta.url));
export const outDir = join(root, "build", "shots", PHASE);
mkdirSync(outDir, { recursive: true });

export const sizes = [
  { name: "wide", suffix: "", viewport: WIDE, deviceScaleFactor: 1 },
  { name: "phone", suffix: "-phone", viewport: PHONE, deviceScaleFactor: 2 },
] as const;

export type Size = (typeof sizes)[number];

/** Where a page is looked at: its window, and how much denser the screen is than a pixel of CSS. */
export interface Look {
  name: string;
  viewport: { width: number; height: number };
  deviceScaleFactor: number;
}

/** The six widths of the last look at every page, two phones, a tablet each way, a laptop and a monitor, at the page's own height. */
export const widths = [
  { name: "360", viewport: { width: 360, height: 740 }, deviceScaleFactor: 1 },
  { name: "390", viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 },
  { name: "768", viewport: { width: 768, height: 1024 }, deviceScaleFactor: 1 },
  { name: "1024", viewport: { width: 1024, height: 768 }, deviceScaleFactor: 1 },
  { name: "1440", viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 },
  { name: "1920", viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 },
] as const satisfies readonly Look[];

/** A width between the two, where a page's columns change; the mock-up has no picture of it. */
export const tablet = { name: "tablet", suffix: "-tablet", viewport: { width: 768, height: 1024 }, deviceScaleFactor: 1 } as const;

/** A phone held on its side, wider than the mock-up's phone and still under the width where About's columns have room. */
export const sidewaysPhone = { name: "667", suffix: "-667", viewport: { width: 667, height: 375 }, deviceScaleFactor: 2 } as const;

/** The widths of a phone smaller than the mock-up's, where About's table has the least room. */
export const narrowPhones = [
  { name: "360", suffix: "-360", viewport: { width: 360, height: 740 }, deviceScaleFactor: 2 },
  { name: "320", suffix: "-320", viewport: { width: 320, height: 568 }, deviceScaleFactor: 2 },
] as const;

export const pathOf = (id: PageId) => pages.find((page) => page.id === id)?.path ?? "/";

export interface OpenOptions {
  /** The system the browser says it is on: Windows, where the mock-up's switches start. */
  platform?: PlatformName;
  /** False refuses the page's own scripts, as a script blocker does. */
  scripts?: boolean;
}

/** A page of the site, at the mock-up's height when it is one of the four the mock-up has. */
export async function openPage(browser: Browser, size: Look, lang: Lang, id: PageId | "notFound", { platform = "windows", scripts = true }: OpenOptions = {}): Promise<Page> {
  const context = await browser.newContext({ viewport: size.viewport, deviceScaleFactor: size.deviceScaleFactor, bypassCSP: true });
  await keepLanguage(context);
  await stubPlatform(context, platform);
  if (!scripts) {
    await context.route(/\.js(\?.*)?$/, (route) => route.abort());
  }
  const page = await context.newPage();
  await page.goto(id === "notFound" ? (lang === "en" ? "/en/404/" : "/no-such-page/") : address(lang, pathOf(id)));
  if (id !== "notFound" && (size.name === "wide" || size.name === "phone")) {
    await setPageHeight(page, mockupHeights[lang][id][size.name]);
  }
  await page.evaluate(() => document.fonts.ready);
  // A lazy picture below the first screen would be an empty frame in a full-page picture.
  await page.evaluate(async () => {
    for (const image of document.querySelectorAll("img")) {
      image.loading = "eager";
    }
    await Promise.all([...document.images].map((image) => image.decode().catch(() => undefined)));
  });
  return page;
}

/** The site's colour tokens by their value: "#b1bdae" to ["--ink-faint"]. */
export function tokensByHex(): Map<string, string[]> {
  const css = readFileSync(join(root, "src", "styles", "tokens.css"), "utf8");
  const byHex = new Map<string, string[]>();
  for (const [, name, hex] of css.matchAll(/(--[a-z-]+):\s*(#[0-9a-f]{6})\s*;/gi)) {
    byHex.set(hex.toLowerCase(), [...(byHex.get(hex.toLowerCase()) ?? []), name]);
  }
  return byHex;
}

/**
 * The mock-up's page, drawn with the site's own font files in the same browser as the site. It
 * needs the built site, for its fonts. The caller closes the page's context.
 */
export async function openMockup(browser: Browser, size: Size, lang: Lang, file: string): Promise<Page> {
  const context = await browser.newContext({ viewport: size.viewport });
  const page = await context.newPage();
  const assets = join(root, "dist", "_astro");
  const sheets = readdirSync(assets).filter((name) => name.endsWith(".css"));
  const fontRules = sheets.flatMap((name) => readFileSync(join(assets, name), "utf8").match(/@font-face\{[^}]*\}/g) ?? []);
  // The mock-up asks Google for its fonts. The tests ask no one: the same fonts are the site's files.
  await page.route(/^https?:/, (route) => {
    const url = new URL(route.request().url());
    if (url.hostname === "fonts.googleapis.com") {
      return route.fulfill({ contentType: "text/css", body: fontRules.join("\n").replaceAll("url(/_astro/", "url(https://fonts.test/") });
    }
    if (url.hostname === "fonts.test") {
      return route.fulfill({ contentType: "font/woff2", headers: { "Access-Control-Allow-Origin": "*" }, body: readFileSync(join(assets, url.pathname.slice(1))) });
    }
    return route.abort();
  });
  await page.goto(pathToFileURL(join(root, "docs", "site-mockup", lang, `${file}.html`)).href);
  await page.evaluate(() => document.fonts.ready);
  return page;
}

export interface TextOnFelt {
  /** The element's place among the `main *` of the page, so that the same text can be found again in another state of the page. */
  id: number;
  color: string;
  box: Box;
  large: boolean;
  text: string;
}

/**
 * Every text of a page's `main` with no background of its own between it and `stop` (`body` on the site,
 * `.felt` in the mock-up), or, with `on: "wash"`, every other: the texts on a wash or a card.
 */
export async function textsOnFelt(page: Page, stop: string, on: "felt" | "wash" = "felt"): Promise<{ texts: TextOnFelt[]; height: number }> {
  const found = await page.evaluate(([stopSelector, wanted]) => {
    const texts: (TextOnFelt & { view: View | null })[] = [];
    const felt = document.querySelector(stopSelector);
    for (const [id, element] of [...document.querySelectorAll<HTMLElement>("main *")].entries()) {
      const own = [...element.childNodes].filter((node) => node.nodeType === Node.TEXT_NODE && (node.textContent ?? "").trim() !== "");
      // Text that is there for screen readers only is not read against anything.
      if (own.length === 0 || element.getClientRects().length === 0 || element.closest(".visually-hidden")) {
        continue;
      }
      let onFelt = true;
      for (let at: Element | null = element; at && at !== felt; at = at.parentElement) {
        const style = getComputedStyle(at);
        if (style.backgroundImage !== "none" || !/rgba\([^)]*,\s*0\)$|transparent/.test(style.backgroundColor)) {
          onFelt = false;
        }
      }
      const style = getComputedStyle(element);
      // A gold title is painted by its gradient, not by its colour: the titles have a check of their own.
      if (onFelt !== (wanted === "felt") || /rgba\([^)]*,\s*0\)$/.test(style.color)) {
        continue;
      }
      const range = document.createRange();
      range.selectNodeContents(element);
      // A phrase hidden from sight has a box of its own that is not drawn, so the text is measured as if it were not there.
      const phrases = element.querySelectorAll<HTMLElement>(".visually-hidden");
      phrases.forEach((phrase) => (phrase.style.display = "none"));
      const rect = range.getBoundingClientRect();
      phrases.forEach((phrase) => (phrase.style.display = ""));
      const scroller = element.closest<HTMLElement>("[data-scroll-x]");
      const inside = scroller && scroller.getBoundingClientRect().left + scroller.clientLeft + scrollX;
      const fontSize = parseFloat(style.fontSize);
      texts.push({
        id,
        color: style.color,
        box: { x: rect.x + scrollX, y: rect.y + scrollY, width: rect.width, height: rect.height },
        view: scroller && { left: inside as number, right: (inside as number) + scroller.clientWidth },
        large: fontSize >= 24 || (fontSize >= 18.66 && Number(style.fontWeight) >= 700),
        text: (element.textContent ?? "").trim().replace(/\s+/g, " ").slice(0, 40),
      });
    }
    return { texts, height: document.documentElement.scrollHeight };
  }, [stop, on] as const);
  const shown = found.texts.flatMap(({ view, box, ...text }) => {
    const clipped = clipToView(box, view);
    return clipped.cutOff ? [] : [{ ...text, box: clipped.box }];
  });
  return { texts: shown, height: found.height };
}
