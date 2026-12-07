import { statSync } from "node:fs";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { describe, expect, it, vi } from "vitest";
import { languages } from "../../src/i18n";
import ogCard from "../../integrations/og-card.mjs";

describe("the sharing pictures", () => {
  it.each(languages)("the %s picture is a JPEG of 1200 x 630 under 300 000 bytes", async (lang) => {
    const file = new URL(`../../public/og/${lang}.jpg`, import.meta.url);
    const { format, width, height } = await sharp(fileURLToPath(file)).metadata();
    expect({ format, width, height }).toEqual({ format: "jpeg", width: 1200, height: 630 });
    expect(statSync(file).size).toBeLessThan(300_000);
  });
});

describe("the pages the pictures are taken from", () => {
  const setup = (command: string) => {
    const injectRoute = vi.fn();
    ogCard().hooks["astro:config:setup"]({ command, injectRoute });
    return injectRoute.mock.calls.map(([route]) => route as { pattern: string; entrypoint: string });
  };

  it("are two routes of the dev server, one for each language", () => {
    expect(setup("dev")).toEqual([
      { pattern: "/og-card-ro", entrypoint: "./src/og/ro.astro" },
      { pattern: "/og-card-en", entrypoint: "./src/og/en.astro" },
    ]);
  });

  it.each(["build", "preview", "sync"])("are no routes of a %s", (command) => {
    expect(setup(command)).toEqual([]);
  });

  it("have no path segment that is a language, which Astro's router refuses", () => {
    for (const { pattern } of setup("dev")) {
      expect(pattern.split("/").filter((segment) => (languages as readonly string[]).includes(segment))).toEqual([]);
    }
  });
});
