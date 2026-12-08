import { describe, expect, it } from "vitest";
import { links } from "../../src/data/links";
import { repos } from "../../src/data/repos";
import { jsonForScript, videoGame } from "../../src/data/structured-data";
import { en } from "../../src/i18n/en";
import { ro } from "../../src/i18n/ro";

const at = (path: string) => `https://example.test/site${path}`;

describe("the structured data of Home", () => {
  it("is the English game, in English, for the English page", () => {
    expect(videoGame("en", { home: at("/en/"), downloads: at("/en/downloads/"), image: at("/og/en.jpg") })).toEqual({
      "@context": "https://schema.org",
      "@type": "VideoGame",
      name: "Romanian Whist",
      alternateName: "Whist",
      description: en.descriptions.home,
      url: "https://example.test/site/en/",
      image: "https://example.test/site/og/en.jpg",
      inLanguage: ["ro", "en"],
      gamePlatform: ["Windows", "Linux", "macOS", "Browser"],
      numberOfPlayers: { "@type": "QuantitativeValue", minValue: 2, maxValue: 6 },
      isAccessibleForFree: true,
      license: ["https://www.gnu.org/licenses/agpl-3.0.html", "https://www.gnu.org/licenses/gpl-3.0.html"],
      downloadUrl: "https://example.test/site/en/downloads/",
      potentialAction: { "@type": "PlayAction", target: "https://online.ewhist.ro/?lang=en" },
    });
  });

  it("is the Romanian game, in Romanian, for the Romanian page", () => {
    expect(videoGame("ro", { home: at("/"), downloads: at("/downloads/"), image: at("/og/ro.jpg") })).toEqual({
      "@context": "https://schema.org",
      "@type": "VideoGame",
      name: "Whist",
      alternateName: "Romanian Whist",
      description: ro.descriptions.home,
      url: "https://example.test/site/",
      image: "https://example.test/site/og/ro.jpg",
      inLanguage: ["ro", "en"],
      gamePlatform: ["Windows", "Linux", "macOS", "Browser"],
      numberOfPlayers: { "@type": "QuantitativeValue", minValue: 2, maxValue: 6 },
      isAccessibleForFree: true,
      license: ["https://www.gnu.org/licenses/agpl-3.0.html", "https://www.gnu.org/licenses/gpl-3.0.html"],
      downloadUrl: "https://example.test/site/downloads/",
      potentialAction: { "@type": "PlayAction", target: "https://online.ewhist.ro/?lang=ro" },
    });
  });

  it("has an address for every licence the repositories are under, and only those", () => {
    for (const repo of repos) {
      expect(links.licences[repo.licence], repo.name).toMatch(/^https:\/\/www\.gnu\.org\/licenses\/(a?gpl)-3\.0\.html$/);
    }
    expect(Object.keys(links.licences).sort()).toEqual([...new Set(repos.map((repo) => repo.licence))].sort());
  });
});

describe("jsonForScript", () => {
  it("leaves no < in the text, so that nothing in it can close the script", () => {
    const text = jsonForScript({ a: "</script><!-- <b>", "<k>": ["<"] });
    expect(text).not.toContain("<");
    expect(JSON.parse(text)).toEqual({ a: "</script><!-- <b>", "<k>": ["<"] });
  });

  it("is plain JSON otherwise", () => {
    expect(jsonForScript({ a: 1, b: "é" })).toBe('{"a":1,"b":"é"}');
  });
});
