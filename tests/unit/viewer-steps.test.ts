import { describe, expect, it } from "vitest";
import { en } from "../../src/i18n/en";
import { ro } from "../../src/i18n/ro";
import { ZOOMED_FROM, isZoomedIn, positionText, stepIndex, swipeStep } from "../../src/scripts/viewer-steps";

describe("stepIndex", () => {
  it("steps forward and back", () => {
    expect(stepIndex(3, 1, 18)).toBe(4);
    expect(stepIndex(3, -1, 18)).toBe(2);
  });

  it("goes round at both ends", () => {
    expect(stepIndex(17, 1, 18)).toBe(0);
    expect(stepIndex(0, -1, 18)).toBe(17);
    expect(stepIndex(0, -1, 1)).toBe(0);
    expect(stepIndex(5, 1, 6)).toBe(0);
  });

  it("stays at 0 when there is nothing to show", () => {
    expect(stepIndex(0, 1, 0)).toBe(0);
    expect(stepIndex(0, -1, 0)).toBe(0);
  });
});

describe("positionText", () => {
  it("is '3 of 18' in English and '3 din 18' in Romanian", () => {
    expect(positionText(en.screenshots.viewer.position, 3, 18)).toBe("3 of 18");
    expect(positionText(ro.screenshots.viewer.position, 3, 18)).toBe("3 din 18");
  });

  it("counts from the number it is given and the filter's total", () => {
    expect(positionText(en.screenshots.viewer.position, 1, 6)).toBe("1 of 6");
  });
});

describe("swipeStep", () => {
  it("shows the next picture for a swipe to the left and the previous for one to the right", () => {
    expect(swipeStep(-120, 4)).toBe(1);
    expect(swipeStep(120, -4)).toBe(-1);
  });

  it("ignores a short swipe", () => {
    expect(swipeStep(-30, 0)).toBe(0);
    expect(swipeStep(47, 0)).toBe(0);
    expect(swipeStep(48, 0)).toBe(-1);
  });

  it("ignores a move that is more up and down than sideways, as a scroll is", () => {
    expect(swipeStep(-80, 90)).toBe(0);
    expect(swipeStep(-80, 50)).toBe(1);
    expect(swipeStep(-80, 60)).toBe(0);
  });
});

describe("isZoomedIn", () => {
  it("is not a page at 1 or a few percent over, which a visitor cannot see", () => {
    for (const scale of [1, 1.01, 1.06, 1.14]) {
      expect(isZoomedIn(scale), String(scale)).toBe(false);
    }
  });

  it("is a page from 1.15 up, which a visitor can see and would pan", () => {
    for (const scale of [ZOOMED_FROM, 1.150001, 1.5, 3]) {
      expect(isZoomedIn(scale), String(scale)).toBe(true);
    }
    expect(ZOOMED_FROM).toBe(1.15);
  });

  it("is not a page with no scale to read", () => {
    expect(isZoomedIn(undefined)).toBe(false);
    expect(isZoomedIn(Number.NaN)).toBe(false);
  });
});
