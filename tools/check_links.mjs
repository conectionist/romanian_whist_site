#!/usr/bin/env node
// Checks a built site: node tools/check_links.mjs [--dir DIR --base /path/]. Each check is something a visitor,
// a search engine or a sharing service must find in the pages, so a failure fails the build.

import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { en } from "../src/i18n/en.ts";
import { ro } from "../src/i18n/ro.ts";
import { META_CSP } from "../src/data/csp.ts";
import { links } from "../src/data/links.ts";
import { leavesSite } from "../src/data/new-tab.ts";

const root = fileURLToPath(new URL("..", import.meta.url));

// Links to sections that the pages don't have yet. Each is printed, and a link that isn't here fails.
export const KNOWN_MISSING_ANCHORS = [];

// The game's origins: the only links that send a referrer.
const GAME_ORIGINS = new Set(Object.values(links.game).map((address) => new URL(address).origin));

// What a link that opens a new tab says to a screen reader, in the language of the page.
const NEW_TAB = { en: en.newTab, ro: ro.newTab };
// An <a> with what is inside it, and a <span> with its text, for the hidden phrase.
const ANCHOR = /<a\b((?:\s+[^\s=>/]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+))?)*)\s*>([\s\S]*?)<\/a>/g;
const SPAN = /<span\b((?:\s+[^\s=>/]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+))?)*)\s*>([^<]*)<\/span>/g;
const SCRIPT = /<script\b((?:\s+[^\s=>/]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+))?)*)\s*>([\s\S]*?)<\/script>/g;
const TAG = /<([a-zA-Z][a-zA-Z0-9-]*)((?:\s+[^\s=>/]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+))?)*)\s*\/?>/g;
const ATTRIBUTE = /([^\s=>/]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g;
const ADDRESS_ATTRIBUTES = new Set(["href", "src", "poster", "action", "data"]);

function attributesOf(source) {
  const attributes = new Map();
  for (const [, key, double, single, bare] of source.matchAll(ATTRIBUTE)) {
    attributes.set(key.toLowerCase(), decode(double ?? single ?? bare ?? ""));
  }
  return attributes;
}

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

/** What is wrong with a page's structured data: a block that is not JSON, which a search engine would skip. */
export function structuredDataProblems(html) {
  const problems = [];
  for (const [, attributes, text] of html.matchAll(SCRIPT)) {
    if (attributesOf(attributes).get("type") !== "application/ld+json") {
      continue;
    }
    try {
      JSON.parse(text);
    } catch (error) {
      problems.push(`a JSON-LD block that is not JSON: ${error.message}`);
    }
  }
  return problems;
}

/** The <meta> tags of a page that have an attribute with a value, as the tags of the page. */
function metas(pageTags, attribute, value) {
  return pageTags.filter((tag) => tag.name === "meta" && (tag.attributes.get(attribute) ?? "").toLowerCase() === value);
}

/** The first tag before `tag` that loads something, which a policy `<meta>` after it would not cover. */
function loadBefore(pageTags, tag) {
  return pageTags.slice(0, pageTags.indexOf(tag)).find((candidate) => ["script", "link", "style"].includes(candidate.name));
}

// The tags a page that has a canonical address says of itself to a service it is shared on, each once:
// Open Graph's by `property` and Twitter's by `name`.
const SHARING_TAGS = [
  ["property", "og:type"],
  ["property", "og:site_name"],
  ["property", "og:title"],
  ["property", "og:description"],
  ["property", "og:url"],
  ["property", "og:image"],
  ["property", "og:image:width"],
  ["property", "og:image:height"],
  ["property", "og:image:alt"],
  ["property", "og:locale"],
  ["property", "og:locale:alternate"],
  ["name", "twitter:card"],
  ["name", "twitter:image:alt"],
];
// Open Graph's name for each language's locale, written out so that the pages are checked against it and not against their own source.
const OG_LOCALES = { ro: "ro_RO", en: "en_GB" };

/**
 * What is wrong with the head of a page. A policy <meta> covers only what comes after it, so it and the referrer
 * <meta> come first; a 404 page has no address of its own to share, so it has no sharing tags.
 * `exists` says whether an address of the site names a file of the build.
 */
export function headProblems(pageTags, { is404, lang, base, exists }) {
  const problems = [];
  const policies = metas(pageTags, "http-equiv", "content-security-policy");
  if (policies.length !== 1) {
    problems.push(`${policies.length} content-security-policy <meta> tags, where the site has one`);
  }
  for (const policy of policies) {
    if (policy.attributes.get("content") !== META_CSP) {
      problems.push(`its content-security-policy <meta> says ${JSON.stringify(policy.attributes.get("content") ?? "")}, not the site's policy`);
    }
  }
  if (policies.length > 0) {
    const before = loadBefore(pageTags, policies[0]);
    if (before !== undefined) {
      problems.push(`its content-security-policy <meta> comes after a <${before.name}>, which it then does not cover`);
    }
  }
  const referrers = metas(pageTags, "name", "referrer");
  if (referrers.length !== 1) {
    problems.push(`${referrers.length} referrer <meta> tags, where the site has one`);
  }
  for (const referrer of referrers) {
    if (referrer.attributes.get("content") !== "no-referrer") {
      problems.push(`its referrer <meta> says ${JSON.stringify(referrer.attributes.get("content") ?? "")}, not "no-referrer"`);
    }
  }
  if (referrers.length > 0) {
    const before = loadBefore(pageTags, referrers[0]);
    if (before !== undefined) {
      problems.push(`its referrer <meta> comes after a <${before.name}>, whose request it then does not cover`);
    }
  }

  if (is404) {
    const own = pageTags.filter((tag) => tag.name === "meta" && ((tag.attributes.get("property") ?? "").startsWith("og:") || (tag.attributes.get("name") ?? "").startsWith("twitter:")));
    for (const tag of own) {
      problems.push(`a 404 page has the sharing tag ${tag.attributes.get("property") ?? tag.attributes.get("name")}`);
    }
    return problems;
  }

  const content = new Map();
  for (const [attribute, name] of SHARING_TAGS) {
    const found = metas(pageTags, attribute, name);
    if (found.length !== 1) {
      problems.push(`${found.length} ${name} <meta> tags, where a page has one`);
    } else if ((found[0].attributes.get("content") ?? "") === "") {
      problems.push(`its ${name} <meta> is empty`);
    } else {
      content.set(name, found[0].attributes.get("content"));
    }
  }
  if (OG_LOCALES[lang] !== undefined) {
    const other = lang === "ro" ? "en" : "ro";
    if (content.has("og:locale") && content.get("og:locale") !== OG_LOCALES[lang]) {
      problems.push(`its og:locale is ${JSON.stringify(content.get("og:locale"))}, where its language ${lang} has ${OG_LOCALES[lang]}`);
    }
    if (content.has("og:locale:alternate") && content.get("og:locale:alternate") !== OG_LOCALES[other]) {
      problems.push(`its og:locale:alternate is ${JSON.stringify(content.get("og:locale:alternate"))}, where the other language has ${OG_LOCALES[other]}`);
    }
  }
  // Parsed on its own, so that a bad og:url is not reported as a bad og:image.
  let pageOrigin = null;
  if (content.has("og:url")) {
    const address = content.get("og:url");
    try {
      const url = new URL(address);
      if (url.protocol !== "http:" && url.protocol !== "https:") {
        problems.push(`its og:url ${address} is not an http(s) address`);
      } else {
        pageOrigin = url.origin;
      }
    } catch {
      problems.push(`its og:url ${JSON.stringify(address)} is not an absolute address`);
    }
  }
  if (content.has("og:image")) {
    const image = content.get("og:image");
    try {
      const url = new URL(image);
      if (url.protocol !== "http:" && url.protocol !== "https:") {
        problems.push(`its og:image ${image} is not an http(s) address`);
      } else if (pageOrigin !== null && url.origin !== pageOrigin) {
        problems.push(`its og:image ${image} is not on the origin of its og:url`);
      } else if (!url.pathname.startsWith(base)) {
        problems.push(`its og:image ${image} is outside the base path ${base}`);
      } else if (!exists(url.pathname)) {
        problems.push(`its og:image ${image} names no file of the build`);
      }
    } catch {
      problems.push(`its og:image ${JSON.stringify(image)} is not an absolute address`);
    }
  }
  return problems;
}

/**
 * What is wrong with robots.txt: it lets every crawler in, and has one Sitemap line, with the absolute address of
 * the sitemap index under the base path, a file of the build. `exists` says whether an address of the site names one.
 */
export function robotsProblems(text, base, exists) {
  const problems = [];
  const lines = text.split(/\r?\n/).map((line) => line.trim());
  for (const line of lines.filter((line) => /^disallow:\s*\S/i.test(line))) {
    problems.push(`robots.txt has "${line}", where every crawler is let in`);
  }
  const sitemaps = lines.filter((line) => /^sitemap:/i.test(line));
  if (sitemaps.length !== 1) {
    problems.push(`robots.txt has ${sitemaps.length} Sitemap lines, where it has one`);
    return problems;
  }
  const address = sitemaps[0].replace(/^sitemap:\s*/i, "");
  try {
    const url = new URL(address);
    if (url.protocol !== "http:" && url.protocol !== "https:") {
      problems.push(`robots.txt names the sitemap by ${address}, which is not an http(s) address`);
    } else if (url.pathname !== `${base}sitemap-index.xml`) {
      problems.push(`robots.txt names the sitemap at ${url.pathname}, where it is at ${base}sitemap-index.xml`);
    } else if (!exists(url.pathname)) {
      problems.push(`robots.txt names ${address}, which is no file of the build`);
    }
  } catch {
    problems.push(`robots.txt names the sitemap by ${JSON.stringify(address)}, which is not an absolute address`);
  }
  return problems;
}

function walk(dir) {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? walk(path) : [path];
  });
}

/** The file name an address ends in, or null when it has a % that is not an escape. */
function fileNameOf(url) {
  try {
    return decodeURIComponent(url.pathname.split("/").pop() ?? "");
  } catch {
    return null;
  }
}

/**
 * What is wrong with the links of a page that opens a new tab or ought to. A link opens one when it leaves the site,
 * which its address says as leavesSite decides, and downloads no file, which its data-file says: it has
 * target="_blank", rel="noopener" and the hidden phrase, in the page's language. Every other link has none of the three.
 */
export function newTabProblems(html, lang, origin) {
  const problems = [];
  const phrase = NEW_TAB[lang];
  // A page in no language the site has is reported for that, and has no phrase to look for.
  if (phrase === undefined) {
    return problems;
  }
  for (const [, rest, inner] of html.matchAll(ANCHOR)) {
    const attributes = attributesOf(rest);
    const href = attributes.get("href");
    if (href === undefined) {
      continue;
    }
    const words = decode(inner.replace(/<[^>]*>/g, " ")).replace(/\s+/g, " ").trim().slice(0, 40);
    const named = `the link ${href} "${words}"`;
    let url;
    try {
      url = new URL(href, origin ?? "http://site.invalid");
    } catch {
      problems.push(`${named} has an address that cannot be read`);
      continue;
    }
    const leaves = leavesSite(href, origin);
    const download = attributes.has("data-file");
    if (download) {
      const file = fileNameOf(url);
      if (file === null) {
        problems.push(`${named} has data-file ${attributes.get("data-file")}, and its address ends in a file name that cannot be read: a % is not an escape`);
      } else if (file !== attributes.get("data-file")) {
        problems.push(`${named} has data-file ${attributes.get("data-file")}, which its address does not name`);
      }
    }
    const says = [...inner.matchAll(SPAN)].some(([, own, text]) => {
      const span = attributesOf(own);
      return (span.get("class") ?? "").split(/\s+/).includes("visually-hidden") && span.get("lang") === lang && decode(text).trim() === phrase;
    });
    const opens = attributes.has("target");
    if (leaves && !download) {
      if (attributes.get("target") !== "_blank") {
        problems.push(`${named} leaves the site and has no target="_blank"`);
      }
      if (!(attributes.get("rel") ?? "").split(/\s+/).includes("noopener")) {
        problems.push(`${named} opens a new tab and has no rel="noopener"`);
      }
      if (!says) {
        problems.push(`${named} opens a new tab and does not say so: the hidden phrase "${phrase}" in a visually-hidden span with lang="${lang}" is missing`);
      }
    } else {
      const kind = download ? "downloads a file" : "does not leave the site";
      if (opens) {
        problems.push(`${named} ${kind} and has a target`);
      }
      if (says) {
        problems.push(`${named} ${kind} and says it opens a new tab`);
      }
    }
  }
  return problems;
}

/**
 * What is wrong with what the links of a page send along. The pages send no referrer, and a link to the game,
 * alone, overrides that with the site's origin, so that the game can tell where a visitor came from.
 */
export function referrerProblems(html) {
  const problems = [];
  for (const [, rest] of html.matchAll(ANCHOR)) {
    const attributes = attributesOf(rest);
    const href = attributes.get("href");
    if (href === undefined) {
      continue;
    }
    // An address that cannot be read is reported with the links that open a new tab.
    const origin = URL.canParse(href, "http://site.invalid") ? new URL(href, "http://site.invalid").origin : null;
    const game = origin !== null && GAME_ORIGINS.has(origin);
    const policy = attributes.get("referrerpolicy");
    if (game && policy !== "origin") {
      problems.push(`the link ${href} leads to the game and has no referrerpolicy="origin"`);
    }
    if (!game && policy !== undefined) {
      problems.push(`the link ${href} has a referrerpolicy, which only a link to the game has`);
    }
  }
  return problems;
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

  const decoded = (path) => {
    try {
      return decodeURIComponent(path);
    } catch {
      return null;
    }
  };

  // The file an address of the site names, or null for an address outside it or one that cannot be read.
  const fileOf = (address) => {
    if (!address.startsWith(base)) {
      return null;
    }
    const path = decoded(address.slice(base.length));
    return path === null ? null : join(dir, path === "" || path.endsWith("/") ? `${path}index.html` : path);
  };

  const exists = (address) => {
    const target = fileOf(address);
    return target !== null && existsSync(target) && statSync(target).isFile();
  };

  if (existsSync(join(dir, "robots.txt"))) {
    robotsProblems(readFileSync(join(dir, "robots.txt"), "utf8"), base, exists).forEach((message) => problems.push(message));
  } else {
    problems.push("robots.txt does not exist");
  }

  for (const [file, page] of pages) {
    const name = relative(dir, file);
    const fail = (message) => problems.push(`${name}: ${message}`);
    const is404 = /(^|\/)404(\.html|\/index\.html)$/.test(name);
    const lang = page.tags.find((tag) => tag.name === "html")?.attributes.get("lang");
    if (lang !== "ro" && lang !== "en") {
      fail(`<html lang> is ${JSON.stringify(lang)}`);
    }

    inlineCode(page.tags).forEach(fail);
    headProblems(page.tags, { is404, lang, base, exists }).forEach(fail);
    structuredDataProblems(page.html).forEach(fail);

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
        if (decoded(path.split("?")[0]) === null) {
          fail(`${address} has a % that is not an escape`);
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

    // The page's own address, from its canonical link: a 404 page has none, and every absolute address there leaves the site.
    const canonicalTag = page.tags.find((tag) => tag.name === "link" && tag.attributes.get("rel") === "canonical");
    let origin = null;
    if (canonicalTag) {
      const canonical = canonicalTag.attributes.get("href") ?? "";
      try {
        const url = new URL(canonical);
        if (url.protocol !== "http:" && url.protocol !== "https:") {
          throw new TypeError("not an http(s) address");
        }
        origin = url.origin;
      } catch {
        fail(`its canonical link ${JSON.stringify(canonical)} is not an absolute http(s) address`);
      }
    }
    newTabProblems(page.html, lang, origin).forEach(fail);
    referrerProblems(page.html).forEach(fail);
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
  const { values } = parseArgs({ options: { dir: { type: "string" }, base: { type: "string" } } });
  // Without arguments it checks what the build beside it made: the same folder and base path.
  const dir = resolve(root, values.dir ?? (process.env.OUT_DIR || "dist"));
  const given = values.base ?? (process.env.BASE_PATH || "/");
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
