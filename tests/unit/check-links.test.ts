import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { KNOWN_MISSING_ANCHORS, checkSite } from "../../tools/check_links.mjs";

const dirs: string[] = [];

/** A page at `own` whose other language is at `twin`, with the language script under `base`. */
function page(lang: "ro" | "en", own: string, twin: string, body: string, base = "/"): string {
  const english = lang === "en" ? own : twin;
  return `<!doctype html><html lang="${lang}"><head>
    <link rel="alternate" hreflang="${lang}" href="http://x.test${own}">
    <link rel="alternate" hreflang="${lang === "ro" ? "en" : "ro"}" href="http://x.test${twin}">
    <link rel="alternate" hreflang="x-default" href="http://x.test${english}">
    <script src="${base}language.js"></script></head><body>${body}</body></html>`;
}

function site(files: Record<string, string>): string {
  const dir = mkdtempSync(join(tmpdir(), "check-links-"));
  dirs.push(dir);
  for (const [name, content] of Object.entries({ "language.js": "(function(){})();", ...files })) {
    mkdirSync(dirname(join(dir, name)), { recursive: true });
    writeFileSync(join(dir, name), content);
  }
  return dir;
}

function problemsOf(body: string, more: Record<string, string> = {}): string[] {
  const dir = site({ "index.html": page("ro", "/", "/en/", body), "en/index.html": page("en", "/en/", "/", '<p id="top"></p>'), ...more });
  return checkSite(dir, "/").problems.filter((line) => line.startsWith("index.html"));
}

afterEach(() => {
  for (const dir of dirs.splice(0)) {
    rmSync(dir, { recursive: true, force: true });
  }
});

describe("check_links", () => {
  it("passes a page whose links resolve", () => {
    expect(problemsOf('<a href="/en/">x</a><a href="/en/#top">y</a><a href="https://example.org/">z</a>')).toEqual([]);
  });

  it.each([
    ['<a href="/nowhere/">x</a>', "names no file"],
    ['<a href="/en/#missing">x</a>', "has no #missing"],
    ['<a href="#missing">x</a>', "names nothing on the page"],
    ['<a href="en/">x</a>', "is relative"],
    ['<img src="/missing.png">', "names no file"],
    ['<p style="color:red">x</p>', "a style attribute"],
    ["<style>p{}</style>", "an inline <style>"],
    ["<script>1</script>", "an inline <script>"],
    ['<button onclick="x()">x</button>', "an onclick attribute"],
    ['<img src="data:image/png;base64,AAAA">', "a data: address"],
  ])("fails %s", (body, message) => {
    expect(problemsOf(body).join("\n")).toContain(message);
  });

  it("lets no link miss its section: a link to #rules on a page that has none fails", () => {
    expect(KNOWN_MISSING_ANCHORS).toEqual([]);
    const bare = {
      "about/index.html": page("ro", "/about/", "/en/about/", "<p>no sections</p>"),
      "en/about/index.html": page("en", "/en/about/", "/about/", "<p>no sections</p>"),
    };
    expect(problemsOf('<a href="/about/#rules">x</a>', bare).join("\n")).toContain("/about/#rules: the page has no #rules");
    const whole = { ...bare, "about/index.html": page("ro", "/about/", "/en/about/", '<section id="rules"></section>') };
    expect(problemsOf('<a href="/about/#rules">x</a>', whole)).toEqual([]);
  });

  it("allows a JSON-LD block, which is data", () => {
    expect(problemsOf('<script type="application/ld+json">{"a":1}</script>')).toEqual([]);
  });

  it("fails a page with no twin", () => {
    const dir = site({ "index.html": page("ro", "/", "/en/", "") });
    expect(checkSite(dir, "/").problems.join("\n")).toContain('hreflang="en" link names no page');
  });

  it("fails a language script that is a module", () => {
    expect(problemsOf("", { "language.js": 'import "./x.js";' }).join("\n")).toContain("not a classic script");
  });

  it("fails a data: address and a missing file in a stylesheet", () => {
    const dir = site({
      "index.html": page("ro", "/", "/en/", ""),
      "en/index.html": page("en", "/en/", "/", ""),
      "a.css": "p{background:url(data:image/png;base64,AAAA)}q{background:url(/missing.webp)}",
    });
    const problems = checkSite(dir, "/").problems.join("\n");
    expect(problems).toContain("a data: address");
    expect(problems).toContain("url(/missing.webp) names no file");
  });

  it("checks addresses under a base path", () => {
    const dir = site({
      "index.html": page("ro", "/base/", "/base/en/", '<a href="/base/en/">x</a><a href="/en/">y</a>', "/base/"),
      "en/index.html": page("en", "/base/en/", "/base/", "", "/base/"),
    });
    const problems = checkSite(dir, "/base/").problems;
    expect(problems.join("\n")).toContain("/en/ is outside the base path");
    expect(problems).toHaveLength(1);
  });
});
