import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { en } from "../../src/i18n/en";
import { ro } from "../../src/i18n/ro";
import { otherLang, t } from "../../src/i18n";

type Tree = string | Tree[] | { [key: string]: Tree };

/** Every text of a dictionary, by its dotted key. */
function leaves(tree: Tree, prefix = ""): Map<string, string> {
  if (typeof tree === "string") {
    return new Map([[prefix, tree]]);
  }
  const entries = Array.isArray(tree) ? tree.map((value, index) => [String(index), value] as const) : Object.entries(tree);
  return new Map(entries.flatMap(([key, value]) => [...leaves(value, prefix === "" ? key : `${prefix}.${key}`)]));
}

/** The shape without the lists' lengths: a title may break into more lines in one language. */
function keys(tree: Tree, prefix = ""): string[] {
  if (typeof tree === "string" || Array.isArray(tree)) {
    return [prefix];
  }
  return Object.entries(tree).flatMap(([key, value]) => keys(value, prefix === "" ? key : `${prefix}.${key}`));
}

describe("the dictionaries", () => {
  it("have the same keys", () => {
    expect(keys(ro).sort()).toEqual(keys(en).sort());
  });

  it.each([
    ["en", en],
    ["ro", ro],
  ])("%s has no empty text", (_name, dictionary) => {
    const all = leaves(dictionary);
    expect(all.size).toBeGreaterThan(40);
    for (const [key, value] of all) {
      expect(value.trim(), key).not.toBe("");
    }
  });

  it("Romanian is written with the comma below, never the cedilla", () => {
    expect(readFileSync(new URL("../../src/i18n/ro.ts", import.meta.url), "utf8")).not.toMatch(/[şţŞŢ]/);
  });

  it("the game is Romanian Whist in English and Whist in Romanian", () => {
    expect(en.brand).toBe("Romanian Whist");
    expect(ro.brand).toBe("Whist");
    expect(en.home.titleLines.join(" ")).toBe(en.brand);
    expect(ro.home.titleLines.join(" ")).toBe(ro.brand);
  });

  it.each([
    ["en", en],
    ["ro", ro],
  ])("%s has the downloads text, with the placeholders the page fills in", (_name, dictionary) => {
    const text = dictionary.downloads;
    expect(text.downloadFor).toContain("{os}");
    expect(text.otherDownloads).toContain("{os}");
    expect(text.sizeMb).toContain("{n}");
    expect(text.sizeKb).toContain("{n}");
    expect(Object.keys(text.os)).toEqual(["windows", "linux", "macos"]);
    expect(Object.keys(text.formats)).toEqual(["appimage", "tarball"]);
    expect(Object.keys(text.desktop.starts)).toEqual(["windows", "appimage", "tarball", "macos"]);
    expect(Object.keys(text.terminal.starts)).toEqual(["windows", "linux", "macos"]);
    // The path is written with a backslash on Windows and a slash elsewhere, as the clients' own text has it.
    expect(text.desktop.starts.windows).toContain("bin\\romanian_whist_desktop.exe");
    expect(text.desktop.starts.tarball).toContain("bin/romanian_whist_desktop");
  });

  it("has the phrase that a link which opens a new tab says to a screen reader, in each language", () => {
    expect(en.newTab).toBe("(opens in a new tab)");
    expect(ro.newTab).toBe("(se deschide într-o filă nouă)");
  });

  it("t() gives each language its own dictionary", () => {
    expect(t("ro")).toBe(ro);
    expect(t("en")).toBe(en);
    expect(otherLang("ro")).toBe("en");
    expect(otherLang("en")).toBe("ro");
  });
});
