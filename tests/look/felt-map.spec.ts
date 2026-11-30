import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { test, type Browser } from "@playwright/test";
import { contrast, groundOf, luminance, parseColor, toHex, type Box, type Rgb } from "../e2e/support/contrast";
import { langs, pages } from "../e2e/support/site";
import { openPage, outDir, root, sizes, type Size } from "./support";

// The felt of each page at the mock-up's height: its lightest pixel in every 100 px band, and the
// contrast of each text colour where the mock-up puts text of that colour straight on the felt.

/** The mock-up's text colours, by the token that holds each. */
const TOKENS: Record<string, string> = {
  "#f3ead6": "--ink-strong",
  "#e9e1cd": "--ink",
  "#efe4c8": "--ink-tagline",
  "#c3cdbd": "--ink-soft",
  "#b9c4b3": "--ink-muted",
  "#a9b5a6": "--ink-faint",
  "#d9cfb8": "--ink-warm",
  "#e2d6b8": "--ink-motto",
  "#e3dccb": "--ink-dim",
  "#f0cd7a": "--gold-text",
  "#e2b65a": "--gold",
  "#9fdcb3": "--good",
  "#f2a58e": "--bad",
};

const FILES = { home: "index", downloads: "downloads", screenshots: "screenshots", about: "about" } as const;
const BAND = 100;

interface Use {
  page: string;
  token: string;
  color: string;
  text: string;
  y: number;
  needed: number;
  ratio: number;
  against: string;
}

const uses: Use[] = [];
const bands: { page: string; rows: { y: number; lightest: string; median: string }[] }[] = [];
const heights: string[] = [];

interface MockupText {
  color: string;
  box: Box;
  large: boolean;
  text: string;
}

/** The mock-up's page, drawn with the site's own font files, and every text that sits straight on its felt. */
async function mockupTexts(browser: Browser, size: Size, lang: string, file: string): Promise<{ texts: MockupText[]; height: number }> {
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
  const result = await page.evaluate(() => {
    const texts: { color: string; box: { x: number; y: number; width: number; height: number }; large: boolean; text: string }[] = [];
    const felt = document.querySelector(".felt");
    for (const element of document.querySelectorAll<HTMLElement>("main *")) {
      const own = [...element.childNodes].filter((node) => node.nodeType === Node.TEXT_NODE && (node.textContent ?? "").trim() !== "");
      if (own.length === 0 || element.getClientRects().length === 0) {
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
      if (!onFelt || /rgba\([^)]*,\s*0\)$/.test(style.color)) {
        continue;
      }
      const range = document.createRange();
      range.selectNodeContents(element);
      const rect = range.getBoundingClientRect();
      const fontSize = parseFloat(style.fontSize);
      texts.push({
        color: style.color,
        box: { x: rect.x + scrollX, y: rect.y + scrollY, width: rect.width, height: rect.height },
        large: fontSize >= 24 || (fontSize >= 18.66 && Number(style.fontWeight) >= 700),
        text: (element.textContent ?? "").trim().replace(/\s+/g, " ").slice(0, 40),
      });
    }
    return { texts, height: document.documentElement.scrollHeight };
  });
  await context.close();
  return result;
}

for (const size of sizes) {
  for (const lang of langs) {
    for (const { id } of pages) {
      const name = `${lang}-${id}${size.suffix}`;
      test(`felt ${name}`, async ({ browser }) => {
        const page = await openPage(browser, size, lang, id);
        const tokens = await page.evaluate((names) => {
          const style = getComputedStyle(document.documentElement);
          return Object.fromEntries(names.map((token) => [token, style.getPropertyValue(token).trim()]));
        }, [...new Set(Object.values(TOKENS))]);
        const main = await page.locator("main").evaluate((element) => {
          const rect = element.getBoundingClientRect();
          return { top: rect.top + scrollY, bottom: rect.bottom + scrollY };
        });
        const ground = await groundOf(page);
        await page.context().close();

        const rows = [];
        for (let y = Math.ceil(main.top); y < main.bottom; y += BAND) {
          const band = ground.summary({ x: 0, y, width: ground.width, height: Math.min(BAND, main.bottom - y) });
          rows.push({ y, lightest: toHex(band.lightest), median: toHex(band.median) });
        }
        bands.push({ page: name, rows });

        const mockup = await mockupTexts(browser, size, lang, FILES[id]);
        heights.push(`${name}: the mock-up drawn here is ${mockup.height} px high, its picture ${ground.height} px`);
        for (const text of mockup.texts) {
          const token = TOKENS[toHex(parseColor(text.color).rgb)];
          if (token === undefined || text.box.y + text.box.height > main.bottom) {
            continue;
          }
          const color = parseColor(tokens[token]).rgb;
          const { ratio, against } = ground.lowestContrast(color, text.box);
          uses.push({ page: name, token, color: toHex(color), text: text.text, y: Math.round(text.box.y), needed: text.large ? 3 : 4.5, ratio, against: toHex(against) });
        }
      });
    }
  }
}

/** The colour nearest to a token's, towards white, that reaches a contrast on a ground. */
function lighter(color: Rgb, ground: Rgb, needed: number): string {
  for (let step = 0; step <= 100; step += 1) {
    const candidate = color.map((channel) => Math.round(channel + (255 - channel) * (step / 100))) as unknown as Rgb;
    if (contrast(candidate, ground) >= needed) {
      return toHex(candidate);
    }
  }
  return "#ffffff";
}

test.afterAll(() => {
  const byToken = new Map<string, Use[]>();
  for (const use of uses) {
    byToken.set(use.token, [...(byToken.get(use.token) ?? []), use]);
  }
  const lines = [
    "# The felt behind the text",
    "",
    "Measured on the site's pages at the mock-up's heights. A text colour is measured wherever the",
    "mock-up puts text of that colour straight on the felt, not in a panel: the lowest contrast over",
    "the pixels behind that text. Small text needs 4.5:1 and large text 3:1.",
    "",
    "## Each text colour, at its worst place",
    "",
    "| Token | Value | Places | Lowest contrast | Needed there | On | Where | Passes | A value that would |",
    "|---|---|---|---|---|---|---|---|---|",
  ];
  for (const [token, all] of [...byToken].sort()) {
    const worst = all.reduce((a, b) => (a.ratio - a.needed < b.ratio - b.needed ? a : b));
    const passes = worst.ratio >= worst.needed;
    const proposal = passes ? "" : lighter(parseColor(worst.color).rgb, parseColor(worst.against).rgb, worst.needed + 0.1);
    lines.push(
      `| \`${token}\` | ${worst.color} | ${all.length} | ${worst.ratio.toFixed(2)} | ${worst.needed} | ${worst.against} | ${worst.page}, y ${worst.y}: "${worst.text}" | ${passes ? "yes" : "**no**"} | ${proposal} |`,
    );
  }
  const failing = uses.filter((use) => use.ratio < use.needed);
  lines.push("", "## Every place that fails", "", "| Page | Token | Text | y | Contrast | Needed | On |", "|---|---|---|---|---|---|---|");
  for (const use of failing) {
    lines.push(`| ${use.page} | \`${use.token}\` ${use.color} | ${use.text} | ${use.y} | ${use.ratio.toFixed(2)} | ${use.needed} | ${use.against} |`);
  }
  if (failing.length === 0) {
    lines.push("| none | | | | | | |");
  }
  lines.push("", "## The lightest pixel of the felt, by band", "", "Each band is 100 px of the page under the header, by its top. Lightest, then median.", "");
  for (const { page, rows } of bands) {
    const lightest = rows.reduce((a, b) => (luminance(parseColor(a.lightest).rgb) > luminance(parseColor(b.lightest).rgb) ? a : b));
    lines.push(`- **${page}**: lightest ${lightest.lightest} at y ${lightest.y}. ${rows.map((row) => `${row.y}: ${row.lightest} ${row.median}`).join("; ")}`);
  }
  lines.push("", "## The mock-up's height as drawn for this", "", ...heights.map((line) => `- ${line}`), "");
  writeFileSync(join(outDir, "felt-map.md"), lines.join("\n"));
  writeFileSync(join(outDir, "felt-map.json"), JSON.stringify({ uses, bands }, null, 2));
});
