import { describe, expect, it } from "vitest";
import { clipToView } from "../e2e/support/contrast";

const text = { x: 100, y: 40, width: 200, height: 20 };

describe("clipToView", () => {
  it("leaves a text in no scrolling box as it is", () => {
    expect(clipToView(text, null)).toEqual({ box: text, cutOff: false });
  });

  it("leaves a text that the box shows whole", () => {
    expect(clipToView(text, { left: 50, right: 400 })).toEqual({ box: text, cutOff: false });
  });

  it("cuts a text to the part the box shows, from either side", () => {
    expect(clipToView(text, { left: 150, right: 400 })).toEqual({ box: { x: 150, y: 40, width: 150, height: 20 }, cutOff: false });
    expect(clipToView(text, { left: 50, right: 250 })).toEqual({ box: { x: 100, y: 40, width: 150, height: 20 }, cutOff: false });
    expect(clipToView(text, { left: 150, right: 250 })).toEqual({ box: { x: 150, y: 40, width: 100, height: 20 }, cutOff: false });
  });

  it("says a text is cut off when the box shows none of it, to the left of it, to the right of it, or as it touches its edge", () => {
    for (const view of [
      { left: 0, right: 100 },
      { left: 300, right: 500 },
      { left: 0, right: 50 },
      { left: 400, right: 600 },
    ]) {
      const clipped = clipToView(text, view);
      expect(clipped.cutOff, JSON.stringify(view)).toBe(true);
      expect(clipped.box.width, JSON.stringify(view)).toBe(0);
    }
  });
});
