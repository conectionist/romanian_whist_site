import { describe, expect, it } from "vitest";
import { assetPath, localizedPath } from "../../src/i18n";

describe("localizedPath", () => {
  it.each([
    ["ro", "/", "/", "/"],
    ["ro", "/downloads/", "/", "/downloads/"],
    ["ro", "/about/#rules", "/", "/about/#rules"],
    ["en", "/", "/", "/en/"],
    ["en", "/downloads/", "/", "/en/downloads/"],
    ["en", "/about/#rules", "/", "/en/about/#rules"],
    ["en", "/404/", "/", "/en/404/"],
    ["ro", "/", "/romanian_whist_site/", "/romanian_whist_site/"],
    ["ro", "/about/#rules", "/romanian_whist_site/", "/romanian_whist_site/about/#rules"],
    ["en", "/", "/romanian_whist_site/", "/romanian_whist_site/en/"],
    ["en", "/screenshots/", "/romanian_whist_site/", "/romanian_whist_site/en/screenshots/"],
    ["en", "/about/#rules", "/romanian_whist_site", "/romanian_whist_site/en/about/#rules"],
    ["ro", "downloads/", "/", "/downloads/"],
  ] as const)("%s %s under %s is %s", (lang, path, base, expected) => {
    expect(localizedPath(lang, path, base)).toBe(expected);
  });

  it("uses the build's base path when none is given", () => {
    expect(localizedPath("en", "/about/")).toBe("/en/about/");
  });
});

describe("assetPath", () => {
  it.each([
    ["/favicon.ico", "/", "/favicon.ico"],
    ["/favicon.ico", "/romanian_whist_site/", "/romanian_whist_site/favicon.ico"],
    ["_astro/language.js", "/romanian_whist_site/", "/romanian_whist_site/_astro/language.js"],
  ])("%s under %s is %s", (path, base, expected) => {
    expect(assetPath(path, base)).toBe(expected);
  });
});
