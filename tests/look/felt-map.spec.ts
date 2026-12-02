import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "@playwright/test";
import { contrast, groundOf, luminance, parseColor, toHex, type Pixels, type Rgb } from "../e2e/support/contrast";
import { langs, pages } from "../e2e/support/site";
import { openMockup, openPage, outDir, sizes, tablet, textsOnFelt, tokensByHex, type TextOnFelt } from "./support";

// The felt of each page at the mock-up's height: its lightest pixel in every 100 px band, and the
// contrast of each text colour on it: where the mock-up puts text of that colour straight on the
// felt, and where the site itself does. The site is also read at 768 px, which the mock-up has no
// picture of, and its texts that sit on a wash or a card are measured against what is behind them.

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
/** The margin a text must have over its needed contrast to count as passing. */
const MARGIN = 0.1;

interface Use {
  page: string;
  token: string;
  color: string;
  text: string;
  y: number;
  needed: number;
  ratio: number;
  against: string;
  /** Set for a text that a box which scrolls cuts off at first, and that is read with the box scrolled to its end. */
  scrolled?: true;
}

/** The mock-up's own texts on its felt, and the site's. */
const uses: Use[] = [];
const siteUses: Use[] = [];
const washUses: Use[] = [];
const bands: { page: string; rows: { y: number; lightest: string; median: string }[] }[] = [];
const heights: string[] = [];
const siteByHex = tokensByHex();

for (const size of [...sizes, tablet]) {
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
        const own = await textsOnFelt(page, "body");
        const washed = await textsOnFelt(page, "body", "wash");
        const ground = await groundOf(page);

        // A box that scrolls shows only part of a table, so the page is read again with the box scrolled to its end, against the ground drawn then.
        // A text in view both times is read once, where more of it shows.
        const reads = new Map<number, { text: TextOnFelt; ground: Pixels; scrolled: boolean }>(washed.texts.map((text) => [text.id, { text, ground, scrolled: false }]));
        const narrow = await page.evaluate(() => [...document.querySelectorAll<HTMLElement>("[data-scroll-x]")].some((box) => box.scrollWidth > box.clientWidth));
        if (narrow) {
          await page.evaluate(() => {
            for (const box of document.querySelectorAll<HTMLElement>("[data-scroll-x]")) {
              box.scrollLeft = box.scrollWidth;
            }
          });
          await page.waitForFunction(() => [...document.querySelectorAll<HTMLElement>("[data-scroll-x]")].every((box) => box.scrollLeft + box.clientWidth >= box.scrollWidth - 1));
          const atEnd = await groundOf(page);
          for (const text of (await textsOnFelt(page, "body", "wash")).texts) {
            const before = reads.get(text.id);
            if (before === undefined || text.box.width > before.text.box.width) {
              reads.set(text.id, { text, ground: atEnd, scrolled: true });
            }
          }
        }
        await page.context().close();

        const rows = [];
        for (let y = Math.ceil(main.top); y < main.bottom; y += BAND) {
          const band = ground.summary({ x: 0, y, width: ground.width, height: Math.min(BAND, main.bottom - y) });
          rows.push({ y, lightest: toHex(band.lightest), median: toHex(band.median) });
        }
        bands.push({ page: name, rows });

        for (const text of own.texts) {
          const { rgb, alpha } = parseColor(text.color);
          // A colour that is no token is measured and listed as such, so that it can't go unseen. One with an alpha is laid over each pixel.
          const token = `${(siteByHex.get(toHex(rgb)) ?? []).join(" / ") || `(no token) ${toHex(rgb)}`}${alpha < 1 ? ` at ${Math.round(alpha * 100)}%` : ""}`;
          const { ratio, against } = ground.lowestContrast(rgb, text.box, alpha);
          siteUses.push({ page: name, token, color: toHex(rgb), text: text.text, y: Math.round(text.box.y), needed: text.large ? 3 : 4.5, ratio, against: toHex(against) });
        }

        // What a wash or a card is made of is part of the ground the text is read on.
        for (const { text, ground: seenOn, scrolled } of [...reads.values()].sort((a, b) => a.text.id - b.text.id)) {
          const { rgb, alpha } = parseColor(text.color);
          const token = `${(siteByHex.get(toHex(rgb)) ?? []).join(" / ") || `(no token) ${toHex(rgb)}`}${alpha < 1 ? ` at ${Math.round(alpha * 100)}%` : ""}`;
          const { ratio, against } = seenOn.lowestContrast(rgb, text.box, alpha);
          washUses.push({
            page: name,
            token,
            color: toHex(rgb),
            text: text.text,
            y: Math.round(text.box.y),
            needed: text.large ? 3 : 4.5,
            ratio,
            against: toHex(against),
            ...(scrolled ? { scrolled: true as const } : {}),
          });
        }

        // The mock-up has no picture at this width.
        if (size.name === "tablet") {
          return;
        }
        const mockupPage = await openMockup(browser, size, lang, FILES[id]);
        const mockup = await textsOnFelt(mockupPage, ".felt");
        await mockupPage.context().close();
        heights.push(`${name}: the mock-up drawn here is ${mockup.height} px high, its picture ${ground.height} px`);
        for (const text of mockup.texts) {
          if (text.box.y + text.box.height > main.bottom) {
            continue;
          }
          const drawn = toHex(parseColor(text.color).rgb);
          const token = TOKENS[drawn];
          // The site's value of the mock-up's token, or the mock-up's own colour where it has no token.
          const color = token === undefined ? parseColor(drawn).rgb : parseColor(tokens[token]).rgb;
          const { ratio, against } = ground.lowestContrast(color, text.box);
          uses.push({ page: name, token: token ?? `(no token) ${drawn}`, color: toHex(color), text: text.text, y: Math.round(text.box.y), needed: text.large ? 3 : 4.5, ratio, against: toHex(against) });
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

/** The worst place of each token, then every place under its need, as the lines of a report. */
function report(all: Use[]): string[] {
  const byToken = new Map<string, Use[]>();
  for (const use of all) {
    byToken.set(use.token, [...(byToken.get(use.token) ?? []), use]);
  }
  const lines = [
    "| Token | Value | Places | Lowest contrast | Needed there | On | Where | Passes | A value that would |",
    "|---|---|---|---|---|---|---|---|---|",
  ];
  for (const [token, uses] of [...byToken].sort()) {
    const worst = uses.reduce((a, b) => (a.ratio - a.needed < b.ratio - b.needed ? a : b));
    const passes = worst.ratio >= worst.needed + MARGIN;
    const proposal = passes ? "" : lighter(parseColor(worst.color).rgb, parseColor(worst.against).rgb, worst.needed + MARGIN);
    lines.push(
      `| \`${token}\` | ${worst.color} | ${uses.length} | ${worst.ratio.toFixed(2)} | ${worst.needed} | ${worst.against} | ${worst.page}, y ${worst.y}: "${worst.text}" | ${passes ? "yes" : "**no**"} | ${proposal} |`,
    );
  }
  const failing = all.filter((use) => use.ratio < use.needed + MARGIN);
  lines.push("", "Every place under its need plus the margin:", "", "| Page | Token | Text | y | Contrast | Needed | On |", "|---|---|---|---|---|---|---|");
  for (const use of failing) {
    lines.push(`| ${use.page} | \`${use.token}\` ${use.color} | ${use.text} | ${use.y} | ${use.ratio.toFixed(2)} | ${use.needed} | ${use.against} |`);
  }
  if (failing.length === 0) {
    lines.push("| none | | | | | | |");
  }
  return lines;
}

test.afterAll(() => {
  const lines = [
    "# The felt behind the text",
    "",
    "Measured on the site's pages at the mock-up's height, which a page taller than the mock-up's keeps.",
    "The lowest contrast of a text colour over the pixels behind that text. Small text needs 4.5:1 and",
    `large text 3:1, and a text passes with a margin of ${MARGIN}.`,
    "",
    "## The site's own texts on the felt, each colour at its worst place",
    "",
    "Every text of a page's `main` that has no background of its own, in the colour the site gives it.",
    "",
    ...report(siteUses),
    "",
    "## The site's texts that sit on a wash or a card, each colour at its worst place",
    "",
    "Every text of a page's `main` that has a background of its own above it, such as a note's wash,",
    "a card's panel or the gold button, measured against the pixels of that background.",
    "",
    ...report(washUses),
    "",
    "## The texts that a box which scrolls cuts off at first",
    "",
    "A page with a box that scrolls sideways is read again with the box scrolled to its end, against the ground drawn then, and each",
    "text that was not whole in view at first is counted once, above and here.",
    washUses.some((use) => use.scrolled)
      ? "The texts below were cut off at first."
      : "No text was cut off at first: About's table of computer players fits a phone (M22), and the list says none.",
    "",
    "| Page | Token | Text | y | Contrast | Needed | On |",
    "|---|---|---|---|---|---|---|",
    ...(washUses.some((use) => use.scrolled)
      ? washUses
          .filter((use) => use.scrolled)
          .map((use) => `| ${use.page} | \`${use.token}\` ${use.color} | ${use.text} | ${use.y} | ${use.ratio.toFixed(2)} | ${use.needed} | ${use.against} |`)
      : ["| none | | | | | | |"]),
    "",
    "## The mock-up's texts on the felt, in the site's colours",
    "",
    "Wherever the mock-up puts text of a colour straight on its felt, the token that holds that colour",
    "is measured at the same place on the site's felt, which says where text of it may go.",
    "",
    ...report(uses),
  ];
  lines.push("", "## The lightest pixel of the felt, by band", "", "Each band is 100 px of the page under the header, by its top. Lightest, then median.", "");
  for (const { page, rows } of bands) {
    const lightest = rows.reduce((a, b) => (luminance(parseColor(a.lightest).rgb) > luminance(parseColor(b.lightest).rgb) ? a : b));
    lines.push(`- **${page}**: lightest ${lightest.lightest} at y ${lightest.y}. ${rows.map((row) => `${row.y}: ${row.lightest} ${row.median}`).join("; ")}`);
  }
  lines.push("", "## The mock-up's height as drawn for this", "", ...heights.map((line) => `- ${line}`), "");
  writeFileSync(join(outDir, "felt-map.md"), lines.join("\n"));
  writeFileSync(join(outDir, "felt-map.json"), JSON.stringify({ uses, siteUses, washUses, bands }, null, 2));
});
