import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { randomBytes } from "node:crypto";
import { afterEach, describe, expect, it } from "vitest";
import { CLIP_BUDGET, PAGE_BUDGET, checkBudgets } from "../../tools/check_budgets.mjs";

const dirs: string[] = [];

function site(files: Record<string, string | Buffer>): string {
  const dir = mkdtempSync(join(tmpdir(), "check-budgets-"));
  dirs.push(dir);
  for (const [name, content] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, name)), { recursive: true });
    writeFileSync(join(dir, name), content);
  }
  return dir;
}

/** Bytes that gzip can't shrink. */
const noise = (length: number) => randomBytes(length);

const page = (head: string) => `<!doctype html><html lang="en"><head>${head}</head><body><p>x</p></body></html>`;

afterEach(() => {
  for (const dir of dirs.splice(0)) {
    rmSync(dir, { recursive: true, force: true });
  }
});

describe("check_budgets", () => {
  it("counts a page's HTML, stylesheet and scripts, gzipped, and passes a light one", () => {
    const dir = site({
      "index.html": page('<link rel="stylesheet" href="/a.css"><script src="/classic.js"></script><script type="module" src="/b.js"></script>'),
      "a.css": "p{color:red}".repeat(200),
      "classic.js": "(function(){})();",
      "b.js": "console.log(1);",
    });
    const result = checkBudgets(dir, "/");
    expect(result.problems).toEqual([]);
    expect(result.pages).toHaveLength(1);
    const [only] = result.pages;
    expect(only.css).toBeGreaterThan(0);
    expect(only.css).toBeLessThan(200);
    expect(only.js).toBeGreaterThan(0);
    expect(only.bytes).toBe(only.html + only.css + only.js);
  });

  it("fails a page over the budget, and passes the same page under a higher one", () => {
    const dir = site({ "index.html": page('<script type="module" src="/big.js"></script>'), "big.js": noise(120_000) });
    expect(PAGE_BUDGET).toBe(100_000);
    const failing = checkBudgets(dir, "/");
    expect(failing.problems.join("\n")).toContain("index.html");
    expect(failing.problems.join("\n")).toContain("over 100000");
    expect(checkBudgets(dir, "/", { pageBudget: 200_000 }).problems).toEqual([]);
  });

  it("follows a module script's static imports, in each form, and counts a file once", () => {
    const dir = site({
      "index.html": page('<script type="module" src="/_astro/main.js"></script><script type="module" src="/_astro/other.js"></script>'),
      "_astro/main.js": 'import"./one.js";import{a as b}from"./two.js";export*from"./three.js";import x from"/_astro/four.js";',
      "_astro/other.js": 'import"./one.js";',
      "_astro/one.js": noise(30_000),
      "_astro/two.js": noise(30_000),
      "_astro/three.js": noise(30_000),
      "_astro/four.js": noise(30_000),
    });
    const [only] = checkBudgets(dir, "/", { pageBudget: Infinity }).pages;
    // Four files of about 30 KB each, once each.
    expect(only.js).toBeGreaterThan(110_000);
    expect(only.js).toBeLessThan(130_000);
  });

  it("follows imports through a chain, and does not follow a dynamic import or a classic script's text", () => {
    const dir = site({
      "index.html": page('<script type="module" src="/a.js"></script><script src="/classic.js"></script>'),
      "a.js": 'import"/b.js";import("/lazy.js");',
      "b.js": 'import"/c.js";',
      "c.js": noise(40_000),
      "lazy.js": noise(40_000),
      "classic.js": 'import"/never.js";',
      "never.js": noise(40_000),
    });
    const [only] = checkBudgets(dir, "/", { pageBudget: Infinity }).pages;
    expect(only.js).toBeGreaterThan(38_000);
    expect(only.js).toBeLessThan(45_000);
  });

  it("does not count a font, and finds files under a base path", () => {
    const dir = site({
      "index.html": page('<link rel="preload" as="font" href="/base/f.woff2"><link rel="stylesheet" href="/base/s.css">'),
      "f.woff2": noise(150_000),
      "s.css": "p{}",
    });
    const [only] = checkBudgets(dir, "/base/").pages;
    expect(only.css).toBeGreaterThan(0);
    expect(only.bytes).toBeLessThan(2000);
  });

  it("fails a video over 800 KB and passes one under it, wherever it is in the folder", () => {
    expect(CLIP_BUDGET).toBe(800_000);
    const dir = site({
      "index.html": page(""),
      "_astro/small.webm": Buffer.alloc(799_999),
      "_astro/big.mp4": Buffer.alloc(800_001),
    });
    const result = checkBudgets(dir, "/");
    expect(result.clips.map((clip) => clip.name).sort()).toEqual(["_astro/big.mp4", "_astro/small.webm"]);
    expect(result.problems).toHaveLength(1);
    expect(result.problems[0]).toContain("big.mp4");
  });
});
