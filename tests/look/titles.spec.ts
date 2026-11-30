import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "@playwright/test";
import { contrast, groundOf, parseColor, toHex, type Rgb } from "../e2e/support/contrast";
import { langs, pages } from "../e2e/support/site";
import { openPage, outDir, sizes } from "./support";

// Each gold title, and the contrast of each colour of its gradient against the felt behind it.

const MARGIN = 28;

interface Title {
  name: string;
  /** The title's box with a margin, in CSS pixels of the page. */
  clip: { x: number; y: number; width: number; height: number };
  scale: number;
  felt: { median: string; lightest: string };
  stops: { color: string; onMedian: number; onLightest: number }[];
}

const titles: Title[] = [];

for (const size of sizes) {
  for (const lang of langs) {
    for (const id of [...pages.map((page) => page.id), "notFound" as const]) {
      const name = `${lang}-${id === "notFound" ? "404" : id}${size.suffix}`;
      test(`title ${name}`, async ({ browser }) => {
        const page = await openPage(browser, size, lang, id);
        const h1 = page.locator("h1");
        const box = await h1.evaluate((element) => {
          const rect = element.getBoundingClientRect();
          return { x: rect.x + scrollX, y: rect.y + scrollY, width: rect.width, height: rect.height };
        });
        const gradient = await h1.evaluate((element) => getComputedStyle(element).backgroundImage.match(/rgba?\([^)]+\)/g) ?? []);
        const width = size.viewport.width;
        const x = Math.max(0, Math.floor(box.x - MARGIN));
        const clip = {
          x,
          y: Math.floor(box.y - MARGIN),
          width: Math.min(Math.ceil(box.width + 2 * MARGIN), width - x),
          height: Math.ceil(box.height + 2 * MARGIN),
        };
        await page.screenshot({ path: join(outDir, `title-${name}.png`), fullPage: true, clip, animations: "disabled" });

        const felt = (await groundOf(page)).summary(box);
        const ratios = (color: Rgb) => ({ color: toHex(color), onMedian: contrast(color, felt.median), onLightest: contrast(color, felt.lightest) });
        titles.push({
          name,
          clip,
          scale: size.deviceScaleFactor,
          felt: { median: toHex(felt.median), lightest: toHex(felt.lightest) },
          stops: gradient.map((stop) => ratios(parseColor(stop).rgb)),
        });
        await page.context().close();
      });
    }
  }
}

test.afterAll(() => {
  const fixed = (value: number) => value.toFixed(2);
  const cell = (stop: Title["stops"][number]) => `${stop.color}: ${fixed(stop.onMedian)} / ${fixed(stop.onLightest)}`;
  const lines = [
    "# The gold titles on the felt",
    "",
    "Each colour of a title's gradient against the felt behind the title, on the page at the mock-up's",
    "height. Large text needs 3:1.",
    "",
    "| Title | Felt: median | Felt: lightest | Top | Middle | Foot |",
    "|---|---|---|---|---|---|",
    ...titles.map((title) => `| ${title.name} | ${title.felt.median} | ${title.felt.lightest} | ${title.stops.map(cell).join(" | ")} |`),
    "",
    "Each cell is the colour, then its contrast on the median pixel and on the lightest one.",
    "",
  ];
  writeFileSync(join(outDir, "gold-titles.md"), lines.join("\n"));
  writeFileSync(join(outDir, "gold-titles.json"), JSON.stringify(titles, null, 2));
});
