import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "@playwright/test";
import { contrast, groundOf, parseColor, toHex, type Box, type Rgb } from "../e2e/support/contrast";
import { langs, pages } from "../e2e/support/site";
import { openPage, outDir, sizes } from "./support";

// Each gold heading of each page, and the contrast of each colour of its gradient against the felt
// behind it. The page's title, its h1, is also drawn beside the mock-up's.

const MARGIN = 28;

interface Title {
  name: string;
  heading: string;
  /** Whether this is the page's h1: only that one sits where the mock-up's picture shows its own. */
  h1: boolean;
  /** The heading's box with a margin, in CSS pixels of the page. */
  clip: { x: number; y: number; width: number; height: number };
  scale: number;
  felt: { median: string; lightest: string };
  stops: { color: string; onMedian: number; onLightest: number }[];
}

interface GoldHeading {
  slug: string;
  text: string;
  h1: boolean;
  box: Box;
  stops: string[];
}

const titles: Title[] = [];

for (const size of sizes) {
  for (const lang of langs) {
    for (const id of [...pages.map((page) => page.id), "notFound" as const]) {
      const base = `${lang}-${id === "notFound" ? "404" : id}`;
      test(`titles ${base}${size.suffix}`, async ({ browser }) => {
        const page = await openPage(browser, size, lang, id);
        // The heading whose letters are painted by a gradient clipped to them.
        const headings = await page.evaluate(() =>
          [...document.querySelectorAll<HTMLElement>("main *")]
            .filter((element) => getComputedStyle(element).backgroundClip === "text" && element.getClientRects().length > 0)
            .map((element, index): GoldHeading => {
              const rect = element.getBoundingClientRect();
              const style = getComputedStyle(element);
              return {
                slug: element.tagName === "H1" ? "" : element.id.replace(/-title$/, "") || `heading-${index + 1}`,
                text: (element.textContent ?? "").trim().replace(/\s+/g, " ").slice(0, 40),
                h1: element.tagName === "H1",
                box: { x: rect.x + scrollX, y: rect.y + scrollY, width: rect.width, height: rect.height },
                stops: style.backgroundImage.match(/rgba?\([^)]+\)/g) ?? [],
              };
            }),
        );
        expect(headings.some((heading) => heading.h1), "the page's h1 is a gold heading").toBe(true);
        const ground = await groundOf(page);
        const width = size.viewport.width;
        for (const heading of headings) {
          const name = `${heading.slug === "" ? base : `${base}-${heading.slug}`}${size.suffix}`;
          const x = Math.max(0, Math.floor(heading.box.x - MARGIN));
          const clip = {
            x,
            y: Math.floor(heading.box.y - MARGIN),
            width: Math.min(Math.ceil(heading.box.width + 2 * MARGIN), width - x),
            height: Math.ceil(heading.box.height + 2 * MARGIN),
          };
          await page.screenshot({ path: join(outDir, `title-${name}.png`), fullPage: true, clip, animations: "disabled" });
          const felt = ground.summary(heading.box);
          const ratios = (color: Rgb) => ({ color: toHex(color), onMedian: contrast(color, felt.median), onLightest: contrast(color, felt.lightest) });
          titles.push({
            name,
            heading: heading.text,
            h1: heading.h1,
            clip,
            scale: size.deviceScaleFactor,
            felt: { median: toHex(felt.median), lightest: toHex(felt.lightest) },
            stops: heading.stops.map((stop) => ratios(parseColor(stop).rgb)),
          });
        }
        await page.context().close();
      });
    }
  }
}

test.afterAll(() => {
  const fixed = (value: number) => value.toFixed(2);
  const cell = (stop: Title["stops"][number]) => `${stop.color}: ${fixed(stop.onMedian)} / ${fixed(stop.onLightest)}`;
  const lines = [
    "# The gold headings on the felt",
    "",
    "Each colour of a heading's gradient against the felt behind the heading, on the page at the",
    "mock-up's height or the page's own, whichever is taller. Large text needs 3:1.",
    "",
    "| Heading | Text | Felt: median | Felt: lightest | Colours, top to foot |",
    "|---|---|---|---|---|",
    ...titles.map((title) => `| ${title.name} | ${title.heading} | ${title.felt.median} | ${title.felt.lightest} | ${title.stops.map(cell).join(" ; ")} |`),
    "",
    "Each colour is followed by its contrast on the median pixel and on the lightest one.",
    "",
  ];
  writeFileSync(join(outDir, "gold-titles.md"), lines.join("\n"));
  writeFileSync(join(outDir, "gold-titles.json"), JSON.stringify(titles, null, 2));
});
