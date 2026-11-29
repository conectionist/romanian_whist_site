import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "@playwright/test";
import { contrast, groundOf, parseColor, toHex, type Rgb } from "../e2e/support/contrast";
import { PROPOSED_GOLD_DEEP } from "../e2e/support/gold";
import { langs, pages } from "../e2e/support/site";
import { openPage, outDir, sizes } from "./support";

// Each gold title twice, with the foot colour as it is and with the one proposed, and the contrast
// of each colour of the gradient against the felt behind the title.

const MARGIN = 28;
const WANTED = 3.1;

interface Title {
  name: string;
  /** The title's box with a margin, in CSS pixels of the page. */
  clip: { x: number; y: number; width: number; height: number };
  scale: number;
  felt: { median: string; lightest: string };
  stops: { color: string; onMedian: number; onLightest: number }[];
  proposed: { color: string; onMedian: number; onLightest: number };
  /** The darkest colour between the foot and the middle of the gradient that reaches 3.1:1 on the lightest pixel. */
  darkestPassing: { color: string; onLightest: number };
}

const titles: Title[] = [];

const mix = (from: Rgb, to: Rgb, share: number): Rgb => [0, 1, 2].map((i) => Math.round(from[i] + (to[i] - from[i]) * share)) as unknown as Rgb;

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
        const stops = gradient.map((stop) => parseColor(stop).rgb);
        const width = size.viewport.width;
        const clip = {
          x: Math.max(0, Math.floor(box.x - MARGIN)),
          y: Math.floor(box.y - MARGIN),
          width: Math.min(width, Math.ceil(box.width + 2 * MARGIN)),
          height: Math.ceil(box.height + 2 * MARGIN),
        };
        clip.width = Math.min(clip.width, width - clip.x);

        await page.screenshot({ path: join(outDir, `title-${name}-current.png`), fullPage: true, clip, animations: "disabled" });
        const style = await page.addStyleTag({ content: `:root { --gold-deep: ${PROPOSED_GOLD_DEEP} !important; }` });
        await page.screenshot({ path: join(outDir, `title-${name}-proposed.png`), fullPage: true, clip, animations: "disabled" });
        await style.evaluate((element) => (element as Element).remove());

        const felt = (await groundOf(page)).summary(box);
        const ratios = (color: Rgb) => ({ color: toHex(color), onMedian: contrast(color, felt.median), onLightest: contrast(color, felt.lightest) });
        const foot = stops[stops.length - 1];
        const middle = stops[stops.length - 2];
        let darkest = middle;
        for (let step = 0; step <= 100; step += 1) {
          const candidate = mix(foot, middle, step / 100);
          if (contrast(candidate, felt.lightest) >= WANTED) {
            darkest = candidate;
            break;
          }
        }
        titles.push({
          name,
          clip,
          scale: size.deviceScaleFactor,
          felt: { median: toHex(felt.median), lightest: toHex(felt.lightest) },
          stops: stops.map(ratios),
          proposed: ratios(parseColor(PROPOSED_GOLD_DEEP).rgb),
          darkestPassing: { color: toHex(darkest), onLightest: contrast(darkest, felt.lightest) },
        });
        await page.context().close();
      });
    }
  }
}

test.afterAll(() => {
  const fixed = (value: number) => value.toFixed(2);
  const lines = [
    "# The gold titles on the felt",
    "",
    "Each colour of a title's gradient against the felt behind the title, on the page at the mock-up's",
    `height. Large text needs 3:1. The proposed foot colour is ${PROPOSED_GOLD_DEEP}.`,
    "",
    "| Title | Felt: median | Felt: lightest | " +
      "Top | Middle | Foot | Proposed foot | Darkest foot at 3.1:1 |",
    "|---|---|---|---|---|---|---|---|",
    ...titles.map((title) => {
      const cell = (stop: { color: string; onMedian: number; onLightest: number }) => `${stop.color}: ${fixed(stop.onMedian)} / ${fixed(stop.onLightest)}`;
      return `| ${title.name} | ${title.felt.median} | ${title.felt.lightest} | ${title.stops.map(cell).join(" | ")} | ${cell(title.proposed)} | ${title.darkestPassing.color} (${fixed(title.darkestPassing.onLightest)}) |`;
    }),
    "",
    "Each cell is the colour, then its contrast on the median pixel and on the lightest one.",
    "",
  ];
  writeFileSync(join(outDir, "gold-titles.md"), lines.join("\n"));
  writeFileSync(join(outDir, "gold-titles.json"), JSON.stringify(titles, null, 2));
});
