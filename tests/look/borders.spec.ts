import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { test, type Page } from "@playwright/test";
import { openMockup, openPage, outDir, sizes } from "./support";

// The mock-up sets sizes that its padding and border come on top of: each such box, and a few with none set, is
// measured in the site and in the mock-up, wide and on a phone. The static Screenshots has no open viewer, so
// the viewer's buttons and picture are held to the canvas's numbers; the Windows files of Downloads are all it shows.

interface Element {
  /** Set where the site differs from the mock-up on a phone on purpose, with the departure's number and what it is. */
  phoneNote?: string;
  name: string;
  /** What the mock-up sets for the box. */
  note: string;
  site: string;
  mockup: string;
  /** A box that is turned, whose own size is the one the design sets. */
  turned?: boolean;
}

/** A box of the open viewer, which the static mock-up cannot show: held to the size the canvas gives it, as a border box. */
interface ViewerElement {
  name: string;
  note: string;
  site: string;
  expected: Box;
  /** Measures the width of the box's border, in place of its size. */
  border?: boolean;
}

const MOCKUP_CARD = "main > section:nth-of-type(2) > ul > li";
const SITE_CARD = "main > section:nth-of-type(2) > ul > li";

const MOCKUP_TILE = "main > section:nth-of-type(2) > ul > li";
const MOCKUP_CLIPS = "main > section:nth-of-type(3) > div:last-child > figure";

const DOWNLOADS: Element[] = [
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

const SCREENSHOTS: Element[] = [
  { name: "A tile", note: "no set size", site: `${MOCKUP_TILE}:nth-of-type(1) > a`, mockup: `${MOCKUP_TILE}:nth-of-type(1) > button` },
  { name: "A tile's 16:10 box", note: "16:10 and a 1 px bottom border", site: `${MOCKUP_TILE}:nth-of-type(1) .thumb`, mockup: `${MOCKUP_TILE}:nth-of-type(1) > button > span:first-child` },
  { name: "A terminal tile's box", note: "16:10 and a 1 px bottom border", site: `${MOCKUP_TILE}:nth-of-type(13) .thumb`, mockup: `${MOCKUP_TILE}:nth-of-type(13) > button > span:first-child` },
  { name: "A badge", note: "no set size", site: `${MOCKUP_TILE}:nth-of-type(1) .badge`, mockup: `${MOCKUP_TILE}:nth-of-type(1) > button > span:nth-child(2) > span:first-child` },
  { name: "The filters' group", note: "no set size", site: ".filters", mockup: ".filters" },
  { name: "A filter", note: "44 px high, no border", site: ".filters .chip:nth-of-type(1)", mockup: ".filters .chip:nth-of-type(1)" },
  { name: "The desktop clip's frame", note: "a 10 px padding and a 1 px border, no set size", site: `${MOCKUP_CLIPS}:nth-of-type(1)`, mockup: `${MOCKUP_CLIPS}:nth-of-type(1)` },
  { name: "The desktop clip's picture", note: "the frame's width, its own height", site: `${MOCKUP_CLIPS}:nth-of-type(1) video`, mockup: `${MOCKUP_CLIPS}:nth-of-type(1) > img` },
  { name: "The terminal clip's frame", note: "a 10 px padding and a 1 px border, no set size", site: `${MOCKUP_CLIPS}:nth-of-type(2)`, mockup: `${MOCKUP_CLIPS}:nth-of-type(2)` },
  { name: "The terminal clip's picture", note: "the frame's width, its own height", site: `${MOCKUP_CLIPS}:nth-of-type(2) video`, mockup: `${MOCKUP_CLIPS}:nth-of-type(2) > img` },
];

const ABOUT: Element[] = [
  { name: "A contents chip", note: "44 px high inside a 1 px border", site: "main > section:nth-of-type(1) > nav > a:nth-of-type(1)", mockup: "main > section:nth-of-type(1) > nav > a:nth-of-type(1)" },
  {
    name: "A step's number",
    note: "40 x 40 inside a 1 px border",
    site: "main > section:nth-of-type(3) li:nth-of-type(1) > .number",
    mockup: "main > section:nth-of-type(3) > div > div:nth-of-type(1) > div:nth-of-type(1) > span",
  },
  { name: "The picture's frame", note: "480 px inside its padding and border", site: "main > section:nth-of-type(2) > figure", mockup: "main > section:nth-of-type(2) > figure" },
  { name: "The picture", note: "the frame's width, its own height", site: "main > section:nth-of-type(2) > figure img", mockup: "main > section:nth-of-type(2) > figure img" },
  {
    name: "The score panel",
    note: "340 px inside its padding and border",
    site: "main > section:nth-of-type(3) > .columns > .score",
    mockup: "main > section:nth-of-type(3) > div > div:nth-of-type(2)",
  },
  {
    name: "The players' table box",
    note: "no set size",
    site: "main > section:nth-of-type(4) > [data-scroll-x]",
    mockup: "main > section:nth-of-type(4) > div:nth-of-type(2)",
    phoneNote: "M22: the table fits the phone, so its rows are taller",
  },
  {
    name: "The table's first column",
    note: "240 px inside 22 px of padding",
    site: "main > section:nth-of-type(4) thead th:nth-of-type(1)",
    mockup: "main > section:nth-of-type(4) thead th:nth-of-type(1)",
    phoneNote: "M22: on a phone the column is as wide as its longest name, with 16 px of padding",
  },
  { name: "A repository card", note: "no set size", site: "main > section:nth-of-type(5) ul > li:nth-of-type(1) > a", mockup: "main > section:nth-of-type(5) ul > li:nth-of-type(1) > a" },
];

// The canvas sets these as a border box (a button is one), so the 1 px border is inside the size.
const VIEWER: ViewerElement[] = [
  { name: "The viewer's Close", note: "48 x 48 inside a 1 px border", site: "#screenshot-viewer .close", expected: { width: 48, height: 48 } },
  { name: "The viewer's Previous", note: "52 x 52 inside a 1 px border", site: "#screenshot-viewer .prev", expected: { width: 52, height: 52 } },
  { name: "The viewer's Next", note: "52 x 52 inside a 1 px border", site: "#screenshot-viewer .next", expected: { width: 52, height: 52 } },
  { name: "The viewer picture's border", note: "1 px", site: "#screenshot-viewer .figure img", expected: { width: 1, height: 1 }, border: true },
  // Not in the mock-up: the plan's 44 px inside a 1 px border.
  { name: "A clip's pause button", note: "44 px inside a 1 px border (the plan's; the mock-up has none)", site: `${MOCKUP_CLIPS}:nth-of-type(1) .pause`, expected: { width: 46, height: 46 } },
];

const PAGES = [
  { id: "downloads", elements: DOWNLOADS },
  { id: "screenshots", elements: SCREENSHOTS },
  { id: "about", elements: ABOUT },
] as const;

interface Box {
  width: number;
  height: number;
}

async function measure(page: Page, elements: Element[], which: "site" | "mockup"): Promise<(Box | null)[]> {
  return page.evaluate(
    ([listed, source]) =>
      listed.map((element) => {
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
    [elements, which] as const,
  );
}

/** The open viewer's boxes, and the pause button, as the site draws them. */
async function measureViewer(page: Page): Promise<(Box | null)[]> {
  return page.evaluate(
    (listed) =>
      listed.map((element) => {
        const found = document.querySelector<HTMLElement>(element.site);
        if (!found) {
          return null;
        }
        if (element.border) {
          const style = getComputedStyle(found);
          return { width: parseFloat(style.borderLeftWidth), height: parseFloat(style.borderTopWidth) };
        }
        const rect = found.getBoundingClientRect();
        return { width: rect.width, height: rect.height };
      }),
    VIEWER,
  );
}

const rows: { page: string; size: string; element: Element; site: Box | null; mockup: Box | null }[] = [];
const viewerRows: { size: string; element: ViewerElement; site: Box | null }[] = [];

for (const size of sizes) {
  for (const { id, elements } of PAGES) {
    test(`borders ${id} ${size.name}`, async ({ browser }) => {
      const sitePage = await openPage(browser, size, "en", id);
      const site = await measure(sitePage, elements, "site");
      if (id === "screenshots") {
        // The pause button is on the page; the rest are in the viewer, which a click opens.
        await sitePage.locator("a[data-tile]").first().click();
        const open = await measureViewer(sitePage);
        VIEWER.forEach((element, index) => viewerRows.push({ size: size.name, element, site: open[index] }));
      }
      await sitePage.context().close();
      const mockupPage = await openMockup(browser, size, "en", id);
      const mockup = await measure(mockupPage, elements, "mockup");
      await mockupPage.context().close();
      elements.forEach((element, index) => rows.push({ page: id, size: size.name, element, site: site[index], mockup: mockup[index] }));
    });
  }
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
    "Downloads: the badge's text and the widths that follow a card's text differ, since the site shows the real release.",
    "",
    "| Page | Element | The mock-up sets | Width x height | Mock-up | Site | Site minus mock-up | Note |",
    "|---|---|---|---|---|---|---|---|",
    ...rows.map(
      (row) =>
        `| ${row.page} | ${row.element.name} | ${row.element.note} | ${row.size} | ${dims(row.mockup)} | ${dims(row.site)} | ${delta(row.site, row.mockup)} | ${row.size === "phone" ? (row.element.phoneNote ?? "") : ""} |`,
    ),
    "",
    "## The viewer's buttons and picture, which the static mock-up cannot show",
    "",
    "Held to the sizes the canvas gives them, as border boxes, with the viewer open in the site. The pause button",
    "is the plan's own, which the mock-up has none of.",
    "",
    "| Element | The canvas sets | Width x height | Canvas | Site | Site minus canvas |",
    "|---|---|---|---|---|---|",
    ...viewerRows.map((row) => `| ${row.element.name} | ${row.element.note} | ${row.size} | ${dims(row.element.expected)} | ${dims(row.site)} | ${delta(row.site, row.element.expected)} |`),
    "",
  ];
  writeFileSync(join(outDir, "borders.md"), lines.join("\n"));
  writeFileSync(join(outDir, "borders.json"), JSON.stringify({ rows, viewerRows }, null, 2));
});
