import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { test, type Page } from "@playwright/test";
import { openMockup, openPage, outDir, sizes } from "./support";

// The mock-up sets sizes that its padding and border come on top of. This measures each such box, and a few
// with no set size, in the site and in the mock-up, wide and on a phone. The mock-up's page shows the Windows
// files and no macOS warning, which is not measured.

interface Element {
  name: string;
  /** What the mock-up sets for the box. */
  note: string;
  site: string;
  mockup: string;
  /** A box that is turned, whose own size is the one the design sets. */
  turned?: boolean;
}

const MOCKUP_CARD = "main > section:nth-of-type(2) > ul > li";
const SITE_CARD = "main > section:nth-of-type(2) > ul > li";

const ELEMENTS: Element[] = [
  { name: "Desktop picture", note: "16:8 and a 1 px border", site: `${SITE_CARD}:nth-of-type(1) > .media`, mockup: `${MOCKUP_CARD}:nth-of-type(1) > img` },
  { name: "Terminal picture box", note: "16:8 and a 1 px border", site: `${SITE_CARD}:nth-of-type(2) > .media`, mockup: `${MOCKUP_CARD}:nth-of-type(2) > div:first-child` },
  { name: "Browser picture", note: "16:8 and a 1 px border", site: `${SITE_CARD}:nth-of-type(3) > .media`, mockup: `${MOCKUP_CARD}:nth-of-type(3) > img` },
  { name: "Android picture box", note: "16:8 and a 1 px border", site: `${SITE_CARD}:nth-of-type(4) > .media`, mockup: `${MOCKUP_CARD}:nth-of-type(4) > div:first-child` },
  { name: "Play now", note: "52 px inside 1.5 px borders", site: `${SITE_CARD}:nth-of-type(3) .foot a`, mockup: `${MOCKUP_CARD}:nth-of-type(3) a.btn-line` },
  { name: "Coming soon", note: "52 px inside 1.5 px borders", site: `${SITE_CARD}:nth-of-type(4) .soon-tag`, mockup: `${MOCKUP_CARD}:nth-of-type(4) > div:last-child > span` },
  { name: "The phone", note: "120 x 210 inside 2 px borders", site: `${SITE_CARD}:nth-of-type(4) .phone`, mockup: `${MOCKUP_CARD}:nth-of-type(4) > div:first-child > div` },
  { name: "The motto band", note: "640 px inside its padding and border", site: "main > section:last-of-type > .band", mockup: "main > section:last-of-type > div" },
  { name: "An ornament's diamond", note: "6 px inside a 1 px border", site: ".page-top .diamond", mockup: ".page-top > div[aria-hidden] > span:nth-of-type(2)", turned: true },
  { name: "A card", note: "no set size", site: `${SITE_CARD}:nth-of-type(1)`, mockup: `${MOCKUP_CARD}:nth-of-type(1)` },
  { name: "A badge", note: "no set size", site: `${SITE_CARD}:nth-of-type(1) .badge`, mockup: `${MOCKUP_CARD}:nth-of-type(1) .card-title + span` },
  { name: "The OS switch", note: "no set size", site: `${SITE_CARD}:nth-of-type(1) .switch`, mockup: `${MOCKUP_CARD}:nth-of-type(1) [role=group]` },
  { name: "A note", note: "no set size", site: "main > section:nth-of-type(3) > .note", mockup: "main > section:nth-of-type(3) > div" },
];

interface Box {
  width: number;
  height: number;
}

async function measure(page: Page, which: "site" | "mockup"): Promise<(Box | null)[]> {
  return page.evaluate(
    ([elements, source]) =>
      elements.map((element) => {
        const found = document.querySelector<HTMLElement>(element[source]);
        if (!found) {
          return null;
        }
        if (element.turned) {
          return { width: found.offsetWidth, height: found.offsetHeight };
        }
        const rect = found.getBoundingClientRect();
        return { width: rect.width, height: rect.height };
      }),
    [ELEMENTS, which] as const,
  );
}

const rows: { size: string; element: Element; site: Box | null; mockup: Box | null }[] = [];

for (const size of sizes) {
  test(`borders ${size.name}`, async ({ browser }) => {
    const sitePage = await openPage(browser, size, "en", "downloads");
    const site = await measure(sitePage, "site");
    await sitePage.context().close();
    const mockupPage = await openMockup(browser, size, "en", "downloads");
    const mockup = await measure(mockupPage, "mockup");
    await mockupPage.context().close();
    ELEMENTS.forEach((element, index) => rows.push({ size: size.name, element, site: site[index], mockup: mockup[index] }));
  });
}

const fixed = (value: number) => (Math.round(value * 10) / 10).toString();
const dims = (box: Box | null) => (box ? `${fixed(box.width)} x ${fixed(box.height)}` : "none");
const delta = (a: Box | null, b: Box | null) => (a && b ? `${fixed(a.width - b.width)} x ${fixed(a.height - b.height)}` : "");

test.afterAll(() => {
  const lines = [
    "# Box sizes beside the mock-up's",
    "",
    "The mock-up sets sizes that its padding and border come on top of. Each box is measured in the",
    "site and in the mock-up drawn in the same browser, in English, as its border box in CSS pixels",
    "(an ornament's diamond by its own size, since it is turned). The last column is the site's minus the mock-up's.",
    "The badge's text and the widths that follow a card's text differ, since the site shows the real release.",
    "",
    "| Element | The mock-up sets | Width x height | Mock-up | Site | Site minus mock-up |",
    "|---|---|---|---|---|---|",
    ...rows.map((row) => `| ${row.element.name} | ${row.element.note} | ${row.size} | ${dims(row.mockup)} | ${dims(row.site)} | ${delta(row.site, row.mockup)} |`),
    "",
  ];
  writeFileSync(join(outDir, "borders.md"), lines.join("\n"));
  writeFileSync(join(outDir, "borders.json"), JSON.stringify(rows, null, 2));
});
