// The viewer's small decisions, kept apart from the page so that they can be tested.

/** The picture a step of one leads to from `current`, going round at both ends. */
export function stepIndex(current: number, step: 1 | -1, total: number): number {
  return total <= 0 ? 0 : (((current + step) % total) + total) % total;
}

/** The viewer's line of position, from the dictionary's pattern: "3 of 18" or "3 din 18". */
export function positionText(pattern: string, position: number, total: number): string {
  return pattern.replace("{n}", String(position)).replace("{total}", String(total));
}

/** A swipe has to be at least this far, in pixels, to count. */
export const SWIPE_DISTANCE = 48;

/** A finger that has moved less than this is still where it was, and which way it is going is not yet told. */
export const DRAG_SLOP = 10;

/**
 * The page counts as zoomed in from this scale, a zoom a visitor can see and would pan. A brush of a second
 * finger leaves a few percent, which is no zoom, and must not turn the swipes off.
 */
export const ZOOMED_FROM = 1.15;

/** Whether a page at the visual viewport's `scale`, or at none when the browser has no such viewport, is zoomed in. */
export function isZoomedIn(scale: number | undefined): boolean {
  return scale !== undefined && scale >= ZOOMED_FROM;
}

/**
 * Which picture a touch that moved by (dx, dy) leads to: a swipe to the left shows the next one,
 * a swipe to the right the previous one. A short one, or one that is more up and down than
 * sideways, as a scroll is, leads nowhere.
 */
export function swipeStep(dx: number, dy: number): 1 | -1 | 0 {
  if (Math.abs(dx) < SWIPE_DISTANCE || Math.abs(dx) < Math.abs(dy) * 1.5) {
    return 0;
  }
  return dx < 0 ? 1 : -1;
}
