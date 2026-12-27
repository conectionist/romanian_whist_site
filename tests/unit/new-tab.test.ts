import { describe, expect, it } from "vitest";
import { links } from "../../src/data/links";
import { gameTab, leavesSite, newTab, tabAttributes } from "../../src/data/new-tab";

const SITE = "https://whist.example";

describe("leavesSite", () => {
  it.each([
    ["an https address on another origin", "https://github.com/o/r", SITE, true],
    ["an http address on another origin", "http://github.com/o/r", SITE, true],
    ["an address on another origin with a query, as the game's is", "https://online.example/?lang=ro", SITE, true],
    ["a protocol-relative address on another origin", "//github.com/o/r", SITE, true],
    ["an address on the same host with another port", "https://whist.example:8443/", SITE, true],
    ["an address on the same host with another scheme", "http://whist.example/", SITE, true],
    ["an address on a host that only starts with the site's", "https://whist.example.org/", SITE, true],
    ["an address in capitals", "HTTPS://GitHub.com/o/r", SITE, true],
    ["an address on the site's own origin", "https://whist.example/en/", SITE, false],
    ["an address on the site's own origin with a base path", "https://whist.example/base/en/", SITE, false],
    ["a protocol-relative address on the site's own origin", "//whist.example/en/", SITE, false],
    ["a path", "/en/downloads/", SITE, false],
    ["a path with a section", "/en/about/#rules", SITE, false],
    ["a section of the page", "#top", SITE, false],
    ["a mailto: address", "mailto:hello@example.org", SITE, false],
    ["a tel: address", "tel:+40123456789", SITE, false],
    ["an address of another scheme", "ftp://example.org/file", SITE, false],
    ["a javascript: address", "javascript:void(0)", SITE, false],
    ["an address that cannot be read", "https://", SITE, false],
    ["an https address when the site's origin is not known", "https://github.com/o/r", null, true],
    ["a protocol-relative address when the site's origin is not known", "//github.com/o/r", null, true],
    ["a path when the site's origin is not known", "/en/", null, false],
    ["a mailto: address when the site's origin is not known", "mailto:hello@example.org", null, false],
  ])("%s: %s", (_name, href, site, leaves) => {
    expect(leavesSite(href, site)).toBe(leaves);
  });

  it("gives a protocol-relative address the scheme of the site", () => {
    expect(leavesSite("//localhost:4321/en/", "http://localhost:4321")).toBe(false);
    expect(leavesSite("//localhost:4321/en/", "https://localhost:4321")).toBe(false);
  });
});

describe("newTab", () => {
  it("opens a tab that has no hold on the page", () => {
    expect(newTab).toEqual({ target: "_blank", rel: "noopener" });
  });
});

describe("the attributes of a link", () => {
  it("of the game send the site's origin, and keep the new tab's with no noreferrer", () => {
    expect(gameTab).toEqual({ target: "_blank", rel: "noopener", referrerpolicy: "origin" });
  });

  it("are the game's, a new tab's or none, by where it leads", () => {
    for (const game of Object.values(links.game)) {
      expect(tabAttributes(game, game, SITE)).toBe(gameTab);
      expect(tabAttributes(game, game, null)).toBe(gameTab);
    }
    expect(tabAttributes("https://github.com/o/r", links.game.ro, SITE)).toBe(newTab);
    expect(tabAttributes("/en/about/", links.game.ro, SITE)).toEqual({});
  });
});
