import { describe, expect, it } from "vitest";
import { clientOrder, clips, screenshots } from "../../src/data/screenshots";
import { en } from "../../src/i18n/en";
import { ro } from "../../src/i18n/ro";

const dictionaries = { en, ro };

describe("the screenshots' data", () => {
  it("has the 18 pictures of the mock-up, in its order: desktop 8, browser 4, terminal 6", () => {
    expect(screenshots.map((shot) => shot.client)).toEqual([
      ...Array(8).fill("desktop"),
      ...Array(4).fill("browser"),
      ...Array(6).fill("terminal"),
    ]);
    expect(screenshots.map((shot) => shot.id)).toEqual([
      "desktop-your-turn",
      "desktop-bidding",
      "desktop-table-6-players",
      "desktop-forehead-round",
      "desktop-final-results",
      "desktop-round-history",
      "desktop-ro-bidding",
      "desktop-ro-rules",
      "browser-hand-8-cards",
      "browser-sheet-online",
      "browser-sheet-lobby",
      "browser-menu",
      "terminal-menu",
      "terminal-opponents",
      "terminal-bidding",
      "terminal-your-turn",
      "terminal-forehead-round",
      "terminal-final-results",
    ]);
  });

  it("has a unique id for each, and the filters' order is desktop, terminal, browser", () => {
    expect(new Set(screenshots.map((shot) => shot.id)).size).toBe(18);
    expect(clientOrder).toEqual(["desktop", "terminal", "browser"]);
  });

  it("has a desktop clip and a terminal clip for each language, and the Romanian page's desktop clip is its own", () => {
    for (const lang of ["en", "ro"] as const) {
      expect(clips[lang].map((clip) => clip.client)).toEqual(["desktop", "terminal"]);
    }
    expect(clips.ro[0].webm).not.toBe(clips.en[0].webm);
    expect(clips.ro[0].mp4).not.toBe(clips.en[0].mp4);
    expect(clips.ro[1]).toEqual(clips.en[1]);
  });
});

describe.each(["en", "ro"] as const)("the %s screenshot captions", (lang) => {
  const captions: Record<string, string> = dictionaries[lang].screenshots.captions;

  it("have a text for every picture, and none that no picture uses", () => {
    const used = new Set<string>(screenshots.map((shot) => shot.caption));
    for (const key of used) {
      expect(captions[key], key).toBeTruthy();
    }
    expect(Object.keys(captions).sort()).toEqual([...used].sort());
  });

  it("have the foreign word of a picture in the English caption only", () => {
    for (const shot of screenshots.filter((candidate) => candidate.foreign !== undefined)) {
      const caption = captions[shot.caption];
      if (lang === "en") {
        expect(caption, shot.id).toContain(shot.foreign);
      } else {
        expect(caption, shot.id).not.toContain(shot.foreign);
      }
    }
  });

  it("have a clip caption, the buttons' names and the viewer's line with its two placeholders", () => {
    const text = dictionaries[lang].screenshots;
    expect(text.clips.desktop).toMatch(/^Desktop:/);
    expect(text.clips.terminal).toMatch(/^Terminal:/);
    expect(text.viewer.position).toContain("{n}");
    expect(text.viewer.position).toContain("{total}");
    expect(text.clipPause).not.toBe(text.clipPlay);
    expect(text.enlarge.endsWith(" ")).toBe(true);
  });
});

describe("the English captions that name a Romanian word", () => {
  it("name the Romanian pictures' words as the pictures show them", () => {
    const foreign = screenshots.flatMap((shot) => (shot.foreign === undefined ? [] : [shot.foreign]));
    expect(foreign).toEqual(["Licitație", "Regulile pe scurt"]);
  });
});
