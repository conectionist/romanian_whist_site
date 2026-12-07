import { expect, type Page } from "@playwright/test";

declare global {
  interface Window {
    __stops: HTMLElement[];
  }
}

/** What the page shows of the element the keyboard has reached. */
export interface Landing {
  /** The element's place among the page's stops, or -1 when it is none of them. */
  at: number;
  what: string;
  focusVisible: boolean;
  outline: { style: string; width: string; color: string };
  onScreen: boolean;
  /** Whether the element, or one inside it, is what a pointer finds at the middle of a visible line box of it. */
  reachable: boolean;
  /** Whether the element is the video that a Tab has not yet left. */
  video: boolean;
}

/** The ring the site draws round the element that has the focus: 2 px of --focus. */
export const RING = { style: "solid", width: "2px", color: "rgb(248, 225, 160)" } as const;

/**
 * The page's keyboard stops in the order the document has them: every link, button, summary, box with a tabindex and
 * video with controls that is drawn and that Tab can reach. They are kept in the page, so each press can be compared
 * with them without touching the page. Returns a name for each.
 */
export async function collectStops(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const name = (element: HTMLElement) => {
      const classes = element.className && typeof element.className === "string" ? `.${element.className.trim().split(/\s+/)[0]}` : "";
      const words = (element.getAttribute("aria-label") ?? element.textContent ?? "").replace(/\s+/g, " ").trim().slice(0, 30);
      return `${element.tagName.toLowerCase()}${element.id ? `#${element.id}` : ""}${classes} "${words}"`;
    };
    const reachable = (element: HTMLElement) => {
      // A closed <details> hides what is in it by content-visibility, which leaves boxes that have no place to be focused.
      const shown = element.getClientRects().length > 0 && element.checkVisibility({ visibilityProperty: true });
      const inert = element.closest("[hidden], [inert], dialog:not([open])") !== null;
      const disabled = (element as HTMLButtonElement).disabled === true;
      const holdsFocus = element.tabIndex >= 0 || (element instanceof HTMLVideoElement && element.controls);
      return shown && !inert && !disabled && holdsFocus;
    };
    window.__stops = [...document.querySelectorAll<HTMLElement>("a[href], button, summary, [tabindex], video[controls]")].filter(reachable);
    return window.__stops.map(name);
  });
}

/** What the page shows of the element that has the focus now. */
export async function landing(page: Page): Promise<Landing> {
  return page.evaluate(() => {
    const active = document.activeElement as HTMLElement | null;
    if (!active || active === document.body) {
      return { at: -1, what: "nothing", focusVisible: false, outline: { style: "", width: "", color: "" }, onScreen: false, reachable: false, video: false };
    }
    const style = getComputedStyle(active);
    // A link inside a sentence that wraps is a box for each line, and the middle of the one box round them all may be another line's text.
    const seen = [...active.getClientRects()].flatMap((box) => {
      const left = Math.max(box.left, 0);
      const right = Math.min(box.right, innerWidth);
      const top = Math.max(box.top, 0);
      const bottom = Math.min(box.bottom, innerHeight);
      return right > left && bottom > top ? [{ x: (left + right) / 2, y: (top + bottom) / 2 }] : [];
    });
    const finds = (point: { x: number; y: number }) => {
      const hit = document.elementFromPoint(point.x, point.y);
      return hit !== null && (hit === active || active.contains(hit));
    };
    return {
      at: window.__stops.indexOf(active),
      what: `${active.tagName.toLowerCase()}${active.id ? `#${active.id}` : ""} "${(active.getAttribute("aria-label") ?? active.textContent ?? "").replace(/\s+/g, " ").trim().slice(0, 30)}"`,
      focusVisible: active.matches(":focus-visible"),
      outline: { style: style.outlineStyle, width: style.outlineWidth, color: style.outlineColor },
      onScreen: seen.length > 0,
      reachable: seen.some(finds),
      video: active instanceof HTMLVideoElement,
    };
  });
}

/** The place of the element that has the focus among the stops: -1 when it is the page itself, and -2 when it is an element that is no stop. */
export async function placeInStops(page: Page): Promise<number> {
  return page.evaluate(() => {
    const active = document.activeElement as HTMLElement | null;
    return !active || active === document.body ? -1 : window.__stops.indexOf(active) === -1 ? -2 : window.__stops.indexOf(active);
  });
}

/**
 * Presses Tab, or Shift+Tab, to the stop at `to` and expects the page to show the keyboard's place well: the focus is on that
 * stop, it is drawn as a keyboard focus with the site's ring, in view, and nothing covers it. `holding` is the stop of a video
 * that keeps the focus for several presses, which are let through.
 */
export async function pressTo(page: Page, key: "Tab" | "Shift+Tab", to: number, names: string[], holding: number | null = null): Promise<void> {
  await page.keyboard.press(key);
  for (let guard = 0; holding !== null && (await placeInStops(page)) === holding && guard < 25; guard += 1) {
    await page.keyboard.press(key);
  }
  let reached = await landing(page);
  // A browser may finish scrolling the stop into view a moment after the key was pressed.
  for (let wait = 0; wait < 20 && reached.at === to && !(reached.onScreen && reached.reachable); wait += 1) {
    await page.waitForTimeout(50);
    reached = await landing(page);
  }
  const where = `${key} to stop ${to + 1} of ${names.length}, ${names[to]}`;
  expect(reached.at, `${where}: the focus is on ${reached.what}`).toBe(to);
  // Shift+Tab enters a video from the end of its own controls, and the browser draws the ring on the control it is on.
  if (!(key === "Shift+Tab" && reached.video)) {
    expect(reached.focusVisible, `${where}: not drawn as a keyboard focus`).toBe(true);
    expect(reached.outline, `${where}: not the site's ring`).toEqual(RING);
  }
  expect(reached.onScreen, `${where}: not in view`).toBe(true);
  expect(reached.reachable, `${where}: something covers its middle`).toBe(true);
}
