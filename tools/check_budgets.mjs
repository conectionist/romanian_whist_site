#!/usr/bin/env node
// Checks the weight of a built site: node tools/check_budgets.mjs [--pages | --dir DIR --base /path/].
// Each page's HTML, stylesheets and scripts together, gzipped, stay under 100 KB, and each video
// file under 800 KB. A script's static imports count with it. The pictures a page loads depend on
// the window it is drawn in, so tests/e2e/budget.spec.ts counts those in a browser. Only Node's own
// modules are used, since the image's build runs this without the development dependencies.

import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { gzipSync } from "node:zlib";
import { tags } from "./check_links.mjs";
import { PAGES_BASE_PATH, PAGES_OUT_DIR } from "./pages.mjs";

const root = fileURLToPath(new URL("..", import.meta.url));

export const PAGE_BUDGET = 100_000;
export const CLIP_BUDGET = 800_000;

// A script's static imports and re-exports. A dynamic import has a parenthesis after it, and is not followed.
const STATIC_IMPORT = /(?:^|[;{}\s])(?:import|export)\s*(?:[\w$*{},\s]+?\s*from\s*)?["']([^"']+)["']/g;

function walk(dir) {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? walk(path) : [path];
  });
}

const gzipped = (path) => gzipSync(readFileSync(path)).length;

/** The files a page loads that count against its budget, as { file, kind } from its address in the site. */
function loaded(html, base, fileOf) {
  const found = new Map();
  const add = (address, kind) => {
    const file = fileOf(address);
    if (file !== null && existsSync(file) && !found.has(file)) {
      found.set(file, kind);
      return true;
    }
    return false;
  };
  const follow = (address) => {
    const file = fileOf(address);
    if (file === null || !existsSync(file)) {
      return;
    }
    for (const [, specifier] of readFileSync(file, "utf8").matchAll(STATIC_IMPORT)) {
      const next = new URL(specifier, `http://site.test${address}`).pathname;
      if (add(next, "js")) {
        follow(next);
      }
    }
  };
  for (const tag of tags(html)) {
    if (tag.name === "link" && tag.attributes.get("rel") === "stylesheet" && tag.attributes.has("href")) {
      add(tag.attributes.get("href").split(/[?#]/)[0], "css");
    }
    if (tag.name === "script" && tag.attributes.has("src")) {
      const address = tag.attributes.get("src").split(/[?#]/)[0];
      if (add(address, "js") && tag.attributes.get("type") === "module") {
        follow(address);
      }
    }
  }
  return found;
}

/**
 * The weight of each page of the site built in `dir` and served under `base`, and of each video, and
 * what is over its budget.
 */
export function checkBudgets(dir, base, { pageBudget = PAGE_BUDGET, clipBudget = CLIP_BUDGET } = {}) {
  const problems = [];
  const files = walk(dir);
  const fileOf = (address) => {
    if (!address.startsWith(base)) {
      return null;
    }
    const path = decodeURIComponent(address.slice(base.length));
    return join(dir, path === "" || path.endsWith("/") ? `${path}index.html` : path);
  };

  const pages = files
    .filter((file) => file.endsWith(".html"))
    .sort()
    .map((file) => {
      const html = readFileSync(file, "utf8");
      const parts = { html: gzipSync(html).length, css: 0, js: 0 };
      for (const [path, kind] of loaded(html, base, fileOf)) {
        parts[kind] += gzipped(path);
      }
      const bytes = parts.html + parts.css + parts.js;
      const name = relative(dir, file);
      if (bytes > pageBudget) {
        problems.push(`${name}: ${bytes} bytes gzipped (HTML ${parts.html}, CSS ${parts.css}, JavaScript ${parts.js}), over ${pageBudget}`);
      }
      return { name, bytes, ...parts };
    });

  const clips = files
    .filter((file) => /\.(webm|mp4)$/.test(file))
    .sort()
    .map((file) => ({ name: relative(dir, file), bytes: statSync(file).size }));
  for (const clip of clips.filter((candidate) => candidate.bytes > clipBudget)) {
    problems.push(`${clip.name}: ${clip.bytes} bytes, over ${clipBudget}`);
  }

  return { problems, pages, clips };
}

function main() {
  const { values } = parseArgs({ options: { pages: { type: "boolean" }, dir: { type: "string" }, base: { type: "string" } } });
  const dir = resolve(root, values.dir ?? (values.pages ? PAGES_OUT_DIR : process.env.OUT_DIR || "dist"));
  const given = values.base ?? (values.pages ? PAGES_BASE_PATH : process.env.BASE_PATH || "/");
  const base = given.endsWith("/") ? given : `${given}/`;
  if (!existsSync(dir)) {
    console.error(`There is no ${dir}: build the site first.`);
    process.exit(1);
  }
  const { problems, pages, clips } = checkBudgets(dir, base);
  const kb = (bytes) => `${(bytes / 1000).toFixed(1)} KB`;
  for (const page of pages) {
    console.log(`${page.name.padEnd(28)} ${kb(page.bytes).padStart(9)} gzipped: HTML ${kb(page.html)}, CSS ${kb(page.css)}, JavaScript ${kb(page.js)}`);
  }
  for (const clip of clips) {
    console.log(`${clip.name.padEnd(28)} ${kb(clip.bytes).padStart(9)}`);
  }
  for (const line of problems) {
    console.error(`FAIL   ${line}`);
  }
  if (pages.length === 0) {
    console.error(`FAIL   ${dir} has no pages`);
    process.exit(1);
  }
  console.log(`${pages.length} pages and ${clips.length} videos checked in ${relative(root, dir)}: ${problems.length} over their budget.`);
  process.exit(problems.length === 0 ? 0 : 1);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main();
}
