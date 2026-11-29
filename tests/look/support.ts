import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import type { Browser, Page } from "@playwright/test";
import { PHONE, WIDE, mockupHeights, setPageHeight } from "../e2e/support/mockup";
import { address, keepLanguage, pages, type Lang, type PageId } from "../e2e/support/site";

/** The folder the pictures go in: one for each phase, so a phase's can be set beside the last one's. */
export const PHASE = "phase-1";

export const root = fileURLToPath(new URL("../..", import.meta.url));
export const outDir = join(root, "build", "shots", PHASE);
mkdirSync(outDir, { recursive: true });

export const sizes = [
  { name: "wide", suffix: "", viewport: WIDE, deviceScaleFactor: 1 },
  { name: "phone", suffix: "-phone", viewport: PHONE, deviceScaleFactor: 2 },
] as const;

export type Size = (typeof sizes)[number];

export const pathOf = (id: PageId) => pages.find((page) => page.id === id)?.path ?? "/";

/** A page of the site, at the mock-up's height when it is one of the four the mock-up has. */
export async function openPage(browser: Browser, size: Size, lang: Lang, id: PageId | "notFound"): Promise<Page> {
  const context = await browser.newContext({ viewport: size.viewport, deviceScaleFactor: size.deviceScaleFactor, bypassCSP: true });
  await keepLanguage(context);
  const page = await context.newPage();
  await page.goto(id === "notFound" ? (lang === "en" ? "/en/404/" : "/no-such-page/") : address(lang, pathOf(id)));
  if (id !== "notFound") {
    await setPageHeight(page, mockupHeights[lang][id][size.name]);
  }
  await page.evaluate(() => document.fonts.ready);
  return page;
}
