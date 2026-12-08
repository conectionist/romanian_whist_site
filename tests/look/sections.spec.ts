import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { test, type Page } from "@playwright/test";
import type { Box } from "../e2e/support/contrast";
import { langs, pages, type PageId } from "../e2e/support/site";
import { openMockup, openPage, outDir, sizes } from "./support";

// Each page beside the mock-up's, both drawn in this browser with the site's fonts: every section's
// box, and the width, position and number of lines of every text in it. A text that is wider, or
// breaks in another place, shows here before the pictures do. pair_shots.py cuts the pictures by
// these boxes.

const FILES: Record<PageId, string> = { home: "index", downloads: "downloads", screenshots: "screenshots", about: "about" };
/** What each page's sections are called, in order; the rest are numbered. */
const SLUGS: Partial<Record<PageId, string[]>> = {
  home: ["hero", "features", "look", "how", "platforms"],
  downloads: ["top", "versions", "notes", "motto"],
  screenshots: ["top", "grid", "motion"],
  about: ["top", "game", "rules", "players", "source", "credits"],
};
/**
 * The boxes of a page that pair_shots.py cuts out one by one, and what each is called, in order: the
 * cards of Downloads, the tiles and clips of Screenshots, and About's frame, score panel, table's box and cards.
 * The site and the mock-up draw them in the same places; where their markup differs, the mock-up has selectors of its own.
 */
const BOXES: Partial<Record<PageId, { selectors: string[]; mockupSelectors?: string[]; names: string[] }>> = {
  downloads: { selectors: ["main > section:nth-of-type(2) > ul > li"], names: ["desktop", "terminal", "browser", "android"] },
  screenshots: {
    selectors: ["main > section:nth-of-type(2) > ul > li", "main > section:nth-of-type(3) > div:last-child > figure"],
    names: [...Array.from({ length: 8 }, (_, index) => `desktop-${index + 1}`), ...Array.from({ length: 4 }, (_, index) => `browser-${index + 1}`), ...Array.from({ length: 6 }, (_, index) => `terminal-${index + 1}`), "clip-desktop", "clip-terminal"],
  },
  about: {
    selectors: ["main > section:nth-of-type(2) > figure", "main > section:nth-of-type(3) > .columns > .score", "main > section:nth-of-type(4) > [data-scroll-x]", "main > section:nth-of-type(5) > ul > li"],
    mockupSelectors: ["main > section:nth-of-type(2) > figure", "main > section:nth-of-type(3) > div > div:nth-of-type(2)", "main > section:nth-of-type(4) > div:nth-of-type(2)", "main > section:nth-of-type(5) > ul > li"],
    names: ["frame", "score", "table-box", "engine", "desktop", "terminal", "server", "browser"],
  },
};
const TOLERANCE = 0.5;

interface Block {
  tag: string;
  text: string;
  x: number;
  y: number;
  width: number;
  height: number;
  lines: number;
}

interface Drawn {
  tag: string;
  box: Box;
  blocks: Block[];
}

/**
 * Where the site differs from the mock-up on purpose, and says so in the report: the departure's number and what it is.
 * `blocks` are the tags of the texts it explains, so that a heading or a sentence of the same section is not taken for it.
 */
const DEPARTURES: readonly {
  number: string;
  page: RegExp;
  section: string;
  /** The card, tile or clip of the section, when the departure is about one box and not the whole section. */
  card?: string;
  /** The tags of the texts that both sides have and that differ in place, width or lines. */
  blocks: readonly string[];
  /** The beginnings of the texts that only one side has: a text changed on purpose is one on each side. */
  texts?: readonly string[];
  what: string;
}[] = [
  {
    number: "M22",
    page: /^(en|ro)-about-phone$/,
    section: "players",
    card: "table-box",
    blocks: ["th", "td"],
    what: "the table fits the phone, where the mock-up's scrolls sideways, so its columns, lines and height differ",
  },
  {
    number: "M25",
    page: /^(en|ro)-home(-phone)?$/,
    section: "look",
    blocks: [],
    what: "the desktop client's picture is 1920 x 1080 now, where the mock-up's is 1920 x 1043, so its box is taller",
  },
  {
    number: "M25",
    page: /^(en|ro)-about(-phone)?$/,
    section: "game",
    card: "frame",
    blocks: [],
    what: "the forehead round's picture is 1920 x 1080 now, where the mock-up's is 1920 x 1043, so its frame is taller",
  },
  {
    number: "M25",
    page: /^(en|ro)-screenshots(-phone)?$/,
    section: "motion",
    card: "clip-desktop",
    blocks: [],
    texts: ["Desktop:"],
    what: "the desktop clip is 1280 x 720 now, where the mock-up's is 1280 x 694, so its box has another height, and its caption says what the new clip shows",
  },
  {
    number: "M25",
    page: /^(en|ro)-screenshots(-phone)?$/,
    section: "grid",
    blocks: [],
    texts: ["Round history:", "Istoricul rundelor:"],
    what: "the round history's caption says what the client's new picture shows, so its text differs from the mock-up's",
  },
];

interface Departure {
  number: string;
  what: string;
  blocks: string[];
  texts: string[];
}
const noteOf = (departure: Departure) => `${departure.number}: ${departure.what}`;

interface Compared {
  /** The section's place among the page's, from 1; 0 for the header and the footer. */
  n: number;
  slug: string;
  /** Set where the site differs from the mock-up on purpose. */
  departure?: Departure;
  site: Box | null;
  mockup: Box | null;
  blocks: { text: string; site: Block | null; mockup: Block | null }[];
}

interface PageRecord {
  name: string;
  scale: number;
  siteHeight: number;
  mockupHeight: number;
  sections: Compared[];
  /** The box of each card, tile or clip, on a page that has them. */
  cards?: { name: string; site: Box; mockup: Box; departure?: Departure }[];
}

/** The header, the sections of `main` and the footer of a page, with the texts in each, and the boxes of its cards. */
async function draw(page: Page, boxSelectors: string[] = []): Promise<{ sections: Drawn[]; height: number; cards: Box[] }> {
  return page.evaluate((selectors) => {
    const pageBox = (rect: DOMRect) => ({ x: rect.x + scrollX, y: rect.y + scrollY, width: rect.width, height: rect.height });
    const roots = [document.querySelector("header"), ...document.querySelectorAll("main > section"), document.querySelector("footer")].filter(
      (element): element is HTMLElement => element !== null,
    );
    const sections = roots.map((root) => {
      const blocks: { tag: string; text: string; x: number; y: number; width: number; height: number; lines: number }[] = [];
      for (const element of root.querySelectorAll<HTMLElement>("*")) {
        if (element.closest("svg, script, style, noscript, .visually-hidden, .skip-link, .menu-label") || element.getClientRects().length === 0) {
          continue;
        }
        const isHeading = /^H[1-6]$/.test(element.tagName);
        // A heading, or the header of a table's row, is one block, whatever it is made of inside.
        const whole = isHeading || element.tagName === "TH";
        if (!whole && element.closest("h1, h2, h3, h4, h5, h6, th")) {
          continue;
        }
        const textNodes: Text[] = [];
        if (whole) {
          const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
          for (let node = walker.nextNode(); node; node = walker.nextNode()) {
            textNodes.push(node as Text);
          }
        } else {
          textNodes.push(...([...element.childNodes].filter((node) => node.nodeType === Node.TEXT_NODE) as Text[]));
        }
        const spoken = textNodes.filter((node) => (node.textContent ?? "").trim() !== "");
        if (spoken.length === 0 || getComputedStyle(element).visibility === "hidden") {
          continue;
        }
        const tops = new Set<number>();
        for (const node of spoken) {
          const range = document.createRange();
          range.selectNodeContents(node);
          for (const rect of range.getClientRects()) {
            tops.add(Math.round(rect.top));
          }
        }
        const range = document.createRange();
        range.selectNodeContents(element);
        // A phrase hidden from sight has a box of its own that is not drawn, so the text is measured as if it were not there.
        const phrases = element.querySelectorAll<HTMLElement>(".visually-hidden");
        phrases.forEach((phrase) => (phrase.style.display = "none"));
        const box = pageBox(range.getBoundingClientRect());
        phrases.forEach((phrase) => (phrase.style.display = ""));
        blocks.push({
          tag: element.tagName.toLowerCase(),
          text: spoken.map((node) => (node.textContent ?? "").trim()).join(" ").replace(/\s+/g, " "),
          x: box.x,
          y: box.y,
          width: box.width,
          height: box.height,
          lines: tops.size,
        });
      }
      return { tag: root.tagName.toLowerCase(), box: pageBox(root.getBoundingClientRect()), blocks };
    });
    const cards = selectors.flatMap((selector) => [...document.querySelectorAll(selector)].map((card) => pageBox(card.getBoundingClientRect())));
    return { sections, height: document.documentElement.scrollHeight, cards };
  }, boxSelectors);
}

/** What makes two texts the same one: its letters and digits, whatever the spacing and the punctuation. */
const keyOf = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");

function compare(id: PageId, site: Drawn[], mockup: Drawn[], name: string): Compared[] {
  const isChrome = (drawn: Drawn) => drawn.tag === "header" || drawn.tag === "footer";
  const siteMain = site.filter((drawn) => !isChrome(drawn));
  const mockupMain = mockup.filter((drawn) => !isChrome(drawn));
  const pairs: { n: number; slug: string; site: Drawn | null; mockup: Drawn | null }[] = [];
  pairs.push({ n: 0, slug: "header", site: site.find((drawn) => drawn.tag === "header") ?? null, mockup: mockup.find((drawn) => drawn.tag === "header") ?? null });
  for (let index = 0; index < Math.max(siteMain.length, mockupMain.length); index += 1) {
    pairs.push({ n: index + 1, slug: SLUGS[id]?.[index] ?? `section-${index + 1}`, site: siteMain[index] ?? null, mockup: mockupMain[index] ?? null });
  }
  pairs.push({ n: 0, slug: "footer", site: site.find((drawn) => drawn.tag === "footer") ?? null, mockup: mockup.find((drawn) => drawn.tag === "footer") ?? null });

  return pairs.map(({ n, slug, site: s, mockup: m }) => {
    const taken = new Set<number>();
    const blocks: Compared["blocks"] = [];
    for (const block of s?.blocks ?? []) {
      const at = (m?.blocks ?? []).findIndex((other, index) => !taken.has(index) && keyOf(other.text) === keyOf(block.text));
      if (at >= 0) {
        taken.add(at);
      }
      blocks.push({ text: block.text, site: block, mockup: at >= 0 ? (m?.blocks[at] ?? null) : null });
    }
    (m?.blocks ?? []).forEach((block, index) => {
      if (!taken.has(index)) {
        blocks.push({ text: block.text, site: null, mockup: block });
      }
    });
    const found = DEPARTURES.find((departure) => departure.page.test(name) && departure.section === slug);
    return { n, slug, ...(found ? { departure: { number: found.number, what: found.what, blocks: [...found.blocks], texts: [...(found.texts ?? [])] } } : {}), site: s?.box ?? null, mockup: m?.box ?? null, blocks };
  });
}

const records: PageRecord[] = [];

for (const size of sizes) {
  for (const lang of langs) {
    for (const { id } of pages) {
      const name = `${lang}-${id}${size.suffix}`;
      test(`sections ${name}`, async ({ browser }) => {
        const sitePage = await openPage(browser, size, lang, id);
        const boxes = BOXES[id];
        const site = await draw(sitePage, boxes?.selectors);
        await sitePage.context().close();
        const mockupPage = await openMockup(browser, size, lang, FILES[id]);
        const mockup = await draw(mockupPage, boxes?.mockupSelectors ?? boxes?.selectors);
        await mockupPage.context().close();
        const cards = site.cards.length === mockup.cards.length ? site.cards.map((box, index) => ({ name: boxes?.names[index] ?? String(index + 1), site: box, mockup: mockup.cards[index] })) : [];
        records.push({
          name,
          scale: size.deviceScaleFactor,
          siteHeight: site.height,
          mockupHeight: mockup.height,
          sections: compare(id, site.sections, mockup.sections, name),
          ...(cards.length > 0
            ? {
                cards: cards.map((card) => {
                  const found = DEPARTURES.find((departure) => departure.page.test(name) && departure.card === card.name);
                  return { ...card, ...(found ? { departure: { number: found.number, what: found.what, blocks: [...found.blocks], texts: [...(found.texts ?? [])] } } : {}) };
                }),
              }
            : {}),
        });
      });
    }
  }
}

const differs = (a: Block, b: Block) => Math.abs(a.x - b.x) > TOLERANCE || Math.abs(a.width - b.width) > TOLERANCE || a.lines !== b.lines;
const fixed = (value: number) => value.toFixed(1);
const where = (block: Block | null) => (block ? `x ${fixed(block.x)}, ${fixed(block.width)} wide, ${block.lines} line${block.lines === 1 ? "" : "s"}` : "none");

test.afterAll(() => {
  const lines = [
    "# The pages beside the mock-up's",
    "",
    "Each page and the mock-up's page of the same name, drawn in this browser with the site's fonts.",
    "A text counts as the same in both when its letters and digits are. It differs when its position",
    `or width is off by more than ${TOLERANCE} px, or it breaks into another number of lines.`,
    "",
  ];
  for (const record of records) {
    const blocks = record.sections.flatMap((section) => section.blocks.map((block) => ({ section, ...block })));
    const both = blocks.filter((block) => block.site && block.mockup);
    const off = both.filter((block) => differs(block.site as Block, block.mockup as Block));
    lines.push(
      `## ${record.name}`,
      "",
      `The site is ${record.siteHeight} px high, the mock-up ${record.mockupHeight} px. ${both.length} texts are in both, and ${off.length} of them differ.`,
      "",
      ...(record.sections.some((section) => section.departure)
        ? [
            `On purpose, in the site plan: ${record.sections.flatMap((section) => (section.departure ? [noteOf(section.departure)] : [])).join("; ")}.${
              record.sections.some((section) => (section.departure?.blocks.length ?? 0) + (section.departure?.texts.length ?? 0) > 0) ? " The texts it explains are marked with its number below." : ""
            }`,
            "",
          ]
        : []),
      "| Section | Site: y, height | Mock-up: y, height | Height of the site's minus the mock-up's | Note |",
      "|---|---|---|---|---|",
      ...record.sections.map((section) => {
        const box = (b: Box | null) => (b ? `${Math.round(b.y)}, ${fixed(b.height)}` : "none");
        const delta = section.site && section.mockup ? fixed(section.site.height - section.mockup.height) : "";
        return `| ${section.n === 0 ? "" : `${section.n} `}${section.slug} | ${box(section.site)} | ${box(section.mockup)} | ${delta} | ${section.departure ? noteOf(section.departure) : ""} |`;
      }),
      "",
    );
    if (record.cards) {
      lines.push(
        "| Card, tile or clip | Site: y, height | Mock-up: y, height | Height of the site's minus the mock-up's | Note |",
        "|---|---|---|---|---|",
        ...record.cards.map(
          (card) => `| ${card.name} | ${Math.round(card.site.y)}, ${fixed(card.site.height)} | ${Math.round(card.mockup.y)}, ${fixed(card.mockup.height)} | ${fixed(card.site.height - card.mockup.height)} | ${card.departure ? noteOf(card.departure) : ""} |`,
        ),
        "",
      );
    }
    const headings = both.filter((block) => /^h[1-3]$/.test((block.site as Block).tag));
    lines.push(
      "Where each heading starts, from the top of the page:",
      "",
      "| Heading | Site: y | Mock-up: y | Site minus mock-up |",
      "|---|---|---|---|",
      ...headings.map((block) => `| ${block.text.slice(0, 40)} | ${fixed((block.site as Block).y)} | ${fixed((block.mockup as Block).y)} | ${fixed((block.site as Block).y - (block.mockup as Block).y)} |`),
      "",
    );
    if (off.length > 0) {
      lines.push(
        "| Section | Text | Site | Mock-up |",
        "|---|---|---|---|",
        ...off.map((block) => {
          const explained = block.section.departure?.blocks.includes((block.site as Block).tag);
          return `| ${block.section.slug}${explained ? ` (${block.section.departure?.number})` : ""} | ${block.text.slice(0, 50)} | ${where(block.site)} | ${where(block.mockup)} |`;
        }),
        "",
      );
    }
    const alone = blocks.filter((block) => !block.site || !block.mockup);
    if (alone.length > 0) {
      lines.push(
        "In one only:",
        "",
        ...alone.map((block) => {
          const explained = block.section.departure?.texts.some((start) => block.text.startsWith(start));
          return `- ${block.section.slug}${explained ? ` (${block.section.departure?.number})` : ""}, ${block.site ? "the site" : "the mock-up"}: ${block.text.slice(0, 60)}`;
        }),
        "",
      );
    }
  }
  writeFileSync(join(outDir, "sections.md"), lines.join("\n"));
  writeFileSync(join(outDir, "sections.json"), JSON.stringify({ pages: records }, null, 2));
});
