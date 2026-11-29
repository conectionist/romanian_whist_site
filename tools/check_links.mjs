#!/usr/bin/env node
// Checks a built site: node tools/check_links.mjs [--pages | --dir DIR --base /path/].
// Every internal link, file and #anchor resolves, every page has its twin in the other language,
// nothing is inline that the content-security-policy would block, and the language script is a
// classic script. --pages checks the build made for GitHub Pages.

import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { PAGES_BASE_PATH, PAGES_OUT_DIR } from "./pages.mjs";

const root = fileURLToPath(new URL("..", import.meta.url));

// Links to sections that the pages don't have yet. Each is printed, and a link that isn't here fails.
export const KNOWN_MISSING_ANCHORS = ["/about/#rules", "/en/about/#rules"];

const TAG = /<([a-zA-Z][a-zA-Z0-9-]*)((?:\s+[^\s=>/]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+))?)*)\s*\/?>/g;
const ATTRIBUTE = /([^\s=>/]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g;
const ADDRESS_ATTRIBUTES = new Set(["href", "src", "poster", "action", "data"]);

function decode(value) {
  return value.replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">");
}

/** Every tag of a page, as its name and attributes. */
export function tags(html) {
  const found = [];
  for (const [, name, rest] of html.matchAll(TAG)) {
    const attributes = new Map();
    for (const [, key, double, single, bare] of rest.matchAll(ATTRIBUTE)) {
      attributes.set(key.toLowerCase(), decode(double ?? single ?? bare ?? ""));
    }
    found.push({ name: name.toLowerCase(), attributes });
  }
  return found;
}

/** What a page has inline that the content-security-policy would block. A JSON-LD block is data, and allowed. */
export function inlineCode(pageTags) {
  const found = [];
  for (const tag of pageTags) {
    if (tag.name === "style") {
      found.push("an inline <style>");
    }
    if (tag.name === "script" && !tag.attributes.has("src") && tag.attributes.get("type") !== "application/ld+json") {
      found.push("an inline <script>");
    }
    for (const [key, value] of tag.attributes) {
      if (key === "style") {
        found.push(`a style attribute on <${tag.name}>`);
      }
      if (/^on[a-z]+$/.test(key)) {
        found.push(`an ${key} attribute on <${tag.name}>`);
      }
      if (/^\s*data:/i.test(value) || (key === "srcset" && /(^|,)\s*data:/i.test(value))) {
        found.push(`a data: address in ${key} on <${tag.name}>`);
      }
    }
  }
  return found;
}

function walk(dir) {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? walk(path) : [path];
  });
}

/** The problems of the site built in `dir` and served under `base`, and the known ones it has. */
export function checkSite(dir, base) {
  const problems = [];
  const known = new Set();
  const files = walk(dir);
  const pages = new Map();
  for (const file of files.filter((path) => path.endsWith(".html"))) {
    const html = readFileSync(file, "utf8");
    const all = tags(html);
    pages.set(file, { html, tags: all, ids: new Set(all.map((tag) => tag.attributes.get("id")).filter(Boolean)) });
  }

  // The file an address of the site names, or null for an address outside it.
  const fileOf = (address) => {
    if (!address.startsWith(base)) {
      return null;
    }
    const path = decodeURIComponent(address.slice(base.length));
    return join(dir, path === "" || path.endsWith("/") ? `${path}index.html` : path);
  };

  for (const [file, page] of pages) {
    const name = relative(dir, file);
    const fail = (message) => problems.push(`${name}: ${message}`);
    const is404 = /(^|\/)404(\.html|\/index\.html)$/.test(name);
    const lang = page.tags.find((tag) => tag.name === "html")?.attributes.get("lang");
    if (lang !== "ro" && lang !== "en") {
      fail(`<html lang> is ${JSON.stringify(lang)}`);
    }

    inlineCode(page.tags).forEach(fail);

    for (const tag of page.tags) {
      const addresses = [...tag.attributes].filter(([key]) => ADDRESS_ATTRIBUTES.has(key)).map(([, value]) => value);
      for (const candidate of (tag.attributes.get("srcset") ?? "").split(",")) {
        const address = candidate.trim().split(/\s+/)[0];
        if (address) {
          addresses.push(address);
        }
      }
      const absolute = tag.name === "link" && ["canonical", "alternate"].includes(tag.attributes.get("rel") ?? "");
      for (const address of addresses) {
        if (absolute) {
          continue;
        }
        if (/^[a-z][a-z0-9+.-]*:/i.test(address) || address.startsWith("//")) {
          continue;
        }
        const [path, anchor] = address.split("#");
        if (path === "") {
          if (anchor && !page.ids.has(anchor)) {
            fail(`#${anchor} names nothing on the page`);
          }
          continue;
        }
        // A 404 page is served at any depth, where a relative address would point somewhere else.
        if (!path.startsWith("/")) {
          fail(`${address} is relative: every address starts at the root`);
          continue;
        }
        const target = fileOf(path.split("?")[0]);
        if (target === null) {
          fail(`${address} is outside the base path ${base}`);
        } else if (!existsSync(target) || statSync(target).isDirectory()) {
          fail(`${address} names no file`);
        } else if (anchor && pages.has(target) && !pages.get(target).ids.has(anchor)) {
          const short = `/${path.slice(base.length)}#${anchor}`;
          if (KNOWN_MISSING_ANCHORS.includes(short)) {
            known.add(address);
          } else {
            fail(`${address}: the page has no #${anchor}`);
          }
        }
      }
    }

    const alternates = new Map(
      page.tags
        .filter((tag) => tag.name === "link" && tag.attributes.get("rel") === "alternate" && tag.attributes.has("hreflang"))
        .map((tag) => [tag.attributes.get("hreflang"), tag.attributes.get("href")]),
    );
    const robots = page.tags.find((tag) => tag.name === "meta" && tag.attributes.get("name") === "robots")?.attributes.get("content") ?? "";
    if (is404) {
      if (alternates.size > 0) {
        fail("a 404 page has hreflang links");
      }
      if (!robots.includes("noindex")) {
        fail("a 404 page is not noindex");
      }
    } else if (lang === "ro" || lang === "en") {
      const other = lang === "ro" ? "en" : "ro";
      const pathOf = (address) => {
        try {
          return new URL(address).pathname;
        } catch {
          return null;
        }
      };
      const own = fileOf(pathOf(alternates.get(lang) ?? "") ?? "");
      const twin = fileOf(pathOf(alternates.get(other) ?? "") ?? "");
      if (own !== file) {
        fail(`its hreflang="${lang}" link does not name the page itself`);
      }
      if (twin === null || !pages.has(twin)) {
        fail(`its hreflang="${other}" link names no page`);
      } else {
        const back = pages.get(twin).tags.find((tag) => tag.name === "link" && tag.attributes.get("hreflang") === lang)?.attributes.get("href");
        if (fileOf(pathOf(back ?? "") ?? "") !== file) {
          fail(`its twin ${relative(dir, twin)} does not link back to it`);
        }
      }
      if (alternates.get("x-default") !== alternates.get("en")) {
        fail("x-default is not the English page");
      }
    }

    const classic = page.tags.filter((tag) => tag.name === "script" && tag.attributes.has("src") && tag.attributes.get("type") !== "module");
    if (classic.length !== 1) {
      fail(`${classic.length} classic scripts, where the language script is the only one`);
    }
    for (const script of classic) {
      const target = fileOf(script.attributes.get("src"));
      if (target !== null && existsSync(target) && /(^|[;{}\s])(import|export)[\s{*("']/.test(readFileSync(target, "utf8"))) {
        fail(`${script.attributes.get("src")} has an import or an export, so it is not a classic script`);
      }
    }
  }

  for (const file of files.filter((path) => path.endsWith(".css"))) {
    const name = relative(dir, file);
    const css = readFileSync(file, "utf8");
    for (const [, quoted, bare] of css.matchAll(/url\(\s*(?:["']([^"']*)["']|([^)]*))\s*\)/g)) {
      const address = (quoted ?? bare).trim();
      if (/^data:/i.test(address)) {
        problems.push(`${name}: a data: address`);
      } else if (address.startsWith("/")) {
        const target = fileOf(address.split(/[?#]/)[0]);
        if (target === null || !existsSync(target)) {
          problems.push(`${name}: url(${address}) names no file`);
        }
      } else if (!/^[a-z][a-z0-9+.-]*:/i.test(address) && !existsSync(join(file, "..", address.split(/[?#]/)[0]))) {
        problems.push(`${name}: url(${address}) names no file`);
      }
    }
  }

  return { problems, known: [...known].sort(), pages: pages.size };
}

function main() {
  const { values } = parseArgs({ options: { pages: { type: "boolean" }, dir: { type: "string" }, base: { type: "string" } } });
  // Without arguments it checks what the build beside it made: the same folder and base path.
  const dir = resolve(root, values.dir ?? (values.pages ? PAGES_OUT_DIR : process.env.OUT_DIR || "dist"));
  const given = values.base ?? (values.pages ? PAGES_BASE_PATH : process.env.BASE_PATH || "/");
  const base = given.endsWith("/") ? given : `${given}/`;
  if (!existsSync(dir)) {
    console.error(`There is no ${dir}: build the site first.`);
    process.exit(1);
  }
  const { problems, known, pages } = checkSite(dir, base);
  for (const line of known) {
    console.log(`known  ${line} names no section yet`);
  }
  for (const line of problems) {
    console.error(`FAIL   ${line}`);
  }
  if (pages === 0) {
    console.error(`FAIL   ${dir} has no pages`);
    process.exit(1);
  }
  console.log(`${pages} pages checked in ${relative(root, dir)}: ${problems.length} problems, ${known.length} known.`);
  process.exit(problems.length === 0 ? 0 : 1);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main();
}
