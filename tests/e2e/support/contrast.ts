import type { Page } from "@playwright/test";
import sharp from "sharp";

export type Rgb = readonly [number, number, number];

export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

export function parseColor(value: string): { rgb: Rgb; alpha: number } {
  const hex = /^#([0-9a-f]{6})$/i.exec(value.trim());
  if (hex) {
    const n = parseInt(hex[1], 16);
    return { rgb: [n >> 16, (n >> 8) & 255, n & 255], alpha: 1 };
  }
  const parts = /^rgba?\(([^)]+)\)$/.exec(value.trim())?.[1].split(/[\s,/]+/).filter(Boolean).map(Number);
  if (parts && parts.length >= 3 && !parts.some(Number.isNaN)) {
    return { rgb: [parts[0], parts[1], parts[2]], alpha: parts[3] ?? 1 };
  }
  // What the browser gives for a colour made by color-mix(): color(srgb 0.76 0.8 0.74 / 0.8), the channels from 0 to 1.
  const srgb = /^color\(srgb\s+([^)]+)\)$/.exec(value.trim())?.[1].split(/[\s/]+/).filter(Boolean).map(Number);
  if (srgb && srgb.length >= 3 && !srgb.some(Number.isNaN)) {
    return { rgb: [Math.round(srgb[0] * 255), Math.round(srgb[1] * 255), Math.round(srgb[2] * 255)], alpha: srgb[3] ?? 1 };
  }
  throw new Error(`not a colour the tests can read: ${value}`);
}

export function toHex([r, g, b]: Rgb): string {
  return `#${[r, g, b].map((channel) => Math.round(channel).toString(16).padStart(2, "0")).join("")}`;
}

export function luminance([r, g, b]: Rgb): number {
  const linear = (channel: number) => {
    const value = channel / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
}

export function contrast(a: Rgb, b: Rgb): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
}

/** A picture of the page as raw pixels, in CSS pixels whatever the screen's density. */
export class Pixels {
  private constructor(
    private readonly data: Buffer,
    readonly width: number,
    readonly height: number,
    private readonly channels: number,
  ) {}

  static async from(png: Buffer, cssWidth: number): Promise<Pixels> {
    const image = sharp(png).removeAlpha();
    const meta = await image.metadata();
    const scaled = meta.width === cssWidth ? image : image.resize({ width: cssWidth, kernel: "nearest" });
    const { data, info } = await scaled.raw().toBuffer({ resolveWithObject: true });
    return new Pixels(data, info.width, info.height, info.channels);
  }

  /** Every pixel of a box, clipped to the picture. */
  *within(box: Box): Generator<Rgb> {
    const left = Math.max(0, Math.floor(box.x));
    const top = Math.max(0, Math.floor(box.y));
    const right = Math.min(this.width, Math.ceil(box.x + box.width));
    const bottom = Math.min(this.height, Math.ceil(box.y + box.height));
    for (let y = top; y < bottom; y += 1) {
      for (let x = left; x < right; x += 1) {
        const at = (y * this.width + x) * this.channels;
        yield [this.data[at], this.data[at + 1], this.data[at + 2]];
      }
    }
  }

  /** The lightest and the median pixel of a box, by luminance. */
  summary(box: Box): { lightest: Rgb; median: Rgb; darkest: Rgb; count: number } {
    const all = [...this.within(box)].map((rgb) => ({ rgb, light: luminance(rgb) })).sort((a, b) => a.light - b.light);
    if (all.length === 0) {
      throw new Error(`the box ${JSON.stringify(box)} is outside the picture`);
    }
    return { darkest: all[0].rgb, median: all[Math.floor(all.length / 2)].rgb, lightest: all[all.length - 1].rgb, count: all.length };
  }

  /**
   * The lowest contrast of a colour against any pixel of a box, and the pixel that gives it. A colour
   * with an alpha is laid over each pixel first, as the browser draws it, so it is judged as seen.
   */
  lowestContrast(color: Rgb, box: Box, alpha = 1): { ratio: number; against: Rgb } {
    let lowest = { ratio: Infinity, against: color };
    for (const pixel of this.within(box)) {
      const seen = alpha >= 1 ? color : ([0, 1, 2].map((channel) => color[channel] * alpha + pixel[channel] * (1 - alpha)) as unknown as Rgb);
      const ratio = contrast(seen, pixel);
      if (ratio < lowest.ratio) {
        lowest = { ratio, against: pixel };
      }
    }
    if (lowest.ratio === Infinity) {
      throw new Error(`the box ${JSON.stringify(box)} is outside the picture`);
    }
    return lowest;
  }
}

const HIDE_TEXT = `
  *, *::before, *::after { color: transparent !important; text-shadow: none !important; caret-color: transparent !important; }
  [data-gold-title] { background-image: none !important; }
`;

/**
 * The page with every letter and icon taken out, so that what is left is the ground each text is
 * read against. It needs a context with bypassCSP: the style is added by the test.
 */
export async function groundOf(page: Page): Promise<Pixels> {
  await page.evaluate(() => {
    for (const element of document.querySelectorAll<HTMLElement>("body *")) {
      const style = getComputedStyle(element);
      if (style.backgroundClip === "text") {
        element.setAttribute("data-gold-title", "");
      }
    }
  });
  const style = await page.addStyleTag({ content: HIDE_TEXT });
  const png = await page.screenshot({ fullPage: true, animations: "disabled", scale: "css" });
  await style.evaluate((element) => (element as Element).remove());
  return Pixels.from(png, await page.evaluate(() => document.documentElement.clientWidth));
}

export interface TextFacts {
  selector: string;
  /** The box of the text itself, in page coordinates, without the element's padding and border; inside a box that scrolls, only the part in view. */
  box: Box;
  /** True when a box that scrolls has cut all of the text off, so that none of it is drawn. */
  cutOff: boolean;
  color: string;
  /** Whether the text counts as large: 24 px, or 18.66 px bold. */
  large: boolean;
  /** The gradient's colours when the element, or one it sits in, is painted with a gradient clipped to the letters. */
  gold: string[] | null;
  goldBox: Box | null;
  text: string;
}

/** The sideways span of what a box that scrolls shows, inside its border, in page coordinates. */
export interface View {
  left: number;
  right: number;
}

/**
 * What a box that scrolls cuts off is not drawn, so it has no ground to be read against: only the part of a text
 * in view counts, and a text the box has cut off entirely is not drawn at all. `view` is null for a text in no such box.
 */
export function clipToView(box: Box, view: View | null): { box: Box; cutOff: boolean } {
  if (view === null) {
    return { box, cutOff: false };
  }
  const left = Math.max(box.x, view.left);
  const right = Math.min(box.x + box.width, view.right);
  return { box: { ...box, x: left, width: Math.max(0, right - left) }, cutOff: right <= left };
}

/** What the contrast checks need to know of an element's text. */
export async function textFacts(page: Page, selector: string): Promise<TextFacts> {
  const found = await page.locator(selector).first().evaluate((element, selector) => {
    const pageBox = (rect: DOMRect) => ({ x: rect.x + scrollX, y: rect.y + scrollY, width: rect.width, height: rect.height });
    const style = getComputedStyle(element);
    const range = document.createRange();
    range.selectNodeContents(element);
    // A phrase hidden from sight has a box of its own that is not drawn, so the text is measured as if it were not there.
    const phrases = element.querySelectorAll<HTMLElement>(".visually-hidden");
    phrases.forEach((phrase) => (phrase.style.display = "none"));
    const drawn = range.getBoundingClientRect();
    phrases.forEach((phrase) => (phrase.style.display = ""));
    const size = parseFloat(style.fontSize);
    const weight = Number(style.fontWeight) || 400;
    const scroller = element.closest<HTMLElement>("[data-scroll-x]");
    const inside = scroller && scroller.getBoundingClientRect().left + scroller.clientLeft + scrollX;
    const view = scroller && { left: inside as number, right: (inside as number) + scroller.clientWidth };

    let clipped: Element | null = element;
    while (clipped && getComputedStyle(clipped).backgroundClip !== "text") {
      clipped = clipped.parentElement;
    }
    const transparent = /rgba\([^)]*,\s*0\)$/.test(style.color) || style.color === "transparent";
    const gradient = clipped && transparent ? getComputedStyle(clipped).backgroundImage : null;

    return {
      selector,
      box: pageBox(drawn),
      view,
      color: style.color,
      large: size >= 24 || (size >= 18.66 && weight >= 700),
      gold: gradient ? (gradient.match(/rgba?\([^)]+\)/g) ?? []) : null,
      goldBox: gradient && clipped ? pageBox(clipped.getBoundingClientRect()) : null,
      text: (element.textContent ?? "").trim().slice(0, 60),
    };
  }, selector);
  const { view, box, ...facts } = found;
  return { ...facts, ...clipToView(box, view) };
}

export interface ContrastResult {
  selector: string;
  text: string;
  kind: "text" | "gold";
  color: string;
  ratio: number;
  against: string;
  needed: number;
  passes: boolean;
}

/** The contrast of an element's text against the ground behind it: one result, or one per colour of a gold title. */
export function measure(facts: TextFacts, ground: Pixels): ContrastResult[] {
  if (facts.gold !== null && facts.goldBox !== null) {
    // The letters of a gold title have no one colour, so each colour of the gradient is taken as theirs.
    return facts.gold.map((stop) => {
      const color = parseColor(stop).rgb;
      const { ratio, against } = ground.lowestContrast(color, facts.goldBox as Box);
      return { selector: facts.selector, text: facts.text, kind: "gold" as const, color: toHex(color), ratio, against: toHex(against), needed: 3, passes: ratio >= 3 };
    });
  }
  const { rgb, alpha } = parseColor(facts.color);
  if (alpha <= 0) {
    throw new Error(`${facts.selector} has an invisible colour, ${facts.color}, which the pixel check cannot judge`);
  }
  const needed = facts.large ? 3 : 4.5;
  const { ratio, against } = ground.lowestContrast(rgb, facts.box, alpha);
  const color = alpha < 1 ? `${toHex(rgb)} at ${Math.round(alpha * 100)}%` : toHex(rgb);
  return [{ selector: facts.selector, text: facts.text, kind: "text", color, ratio, against: toHex(against), needed, passes: ratio >= needed }];
}
