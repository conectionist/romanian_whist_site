#!/usr/bin/env node
// Checks a running site: node tools/smoke.mjs --url http://127.0.0.1:8000 [--dev].
// --dev is the short form for a dev server, which is not asked for the image's headers, caching and 404 pages,
// and is asked for the two pages the sharing pictures are taken from.

import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { META_CSP, SITE_CSP, allowing } from "../src/data/csp.ts";
import { wanted } from "../src/data/release-files.ts";
import { originOf, readSettings } from "../src/scripts/analytics-settings.ts";
import { pageFacts } from "./check_downloads.mjs";

const ROUTES = ["/", "/downloads/", "/screenshots/", "/about/"];
const PAGES = [...ROUTES.map((path) => ({ path, lang: "ro" })), ...ROUTES.map((path) => ({ path: `/en${path}`, lang: "en" }))];
const KEPT = /public|immutable|max-age=[1-9]|s-maxage=[1-9]/;

async function get(baseUrl, path, headers = {}) {
  const response = await fetch(new URL(path, baseUrl), { headers, redirect: "manual", signal: AbortSignal.timeout(10000) });
  return { status: response.status, headers: response.headers, text: await response.text() };
}

// Only the head of a file: a clip is hundreds of kilobytes, and a video player asks for parts of it.
async function getRange(baseUrl, path, range) {
  const response = await fetch(new URL(path, baseUrl), { headers: { Range: range }, redirect: "manual", signal: AbortSignal.timeout(10000) });
  const bytes = (await response.arrayBuffer()).byteLength;
  return { status: response.status, headers: response.headers, bytes };
}

async function waitFor(baseUrl, timeoutMs) {
  const until = Date.now() + timeoutMs;
  for (;;) {
    try {
      await get(baseUrl, "/");
      return;
    } catch (error) {
      if (Date.now() > until) {
        throw new Error(`${baseUrl} did not answer within ${timeoutMs / 1000} s: ${error.message}`);
      }
      await new Promise((resolve) => setTimeout(resolve, 500));
    }
  }
}

const langOf = (html) => /<html[^>]*\slang="([^"]*)"/.exec(html)?.[1];
// The content of each <meta> that has the attribute: the policy's has http-equiv, the referrer's a name.
const metaContents = (html, attribute, value) =>
  [...html.matchAll(/<meta\b([^>]*)>/gi)]
    .filter(([, attributes]) => new RegExp(`\\s${attribute}="${value}"`, "i").test(attributes))
    .map(([, attributes]) => /\scontent="([^"]*)"/i.exec(attributes)?.[1]);
// The language script has a src and is not a module; the structured data is a script too, with no src.
const classicScript = (html) => [...html.matchAll(/<script\b([^>]*)>/g)].map(([, attributes]) => attributes).find((attributes) => /\ssrc="/.test(attributes) && !/type="module"/.test(attributes));

// Runs every check, so that one run shows all that is wrong. A check throws to fail.
export async function checkSite(baseUrl, { dev = false, timeoutMs = 30000, log = console.log } = {}) {
  let failures = 0;
  const check = async (name, run) => {
    try {
      const note = await run();
      log(`ok   ${name}${note ? ` (${note})` : ""}`);
    } catch (error) {
      failures += 1;
      log(`FAIL ${name}: ${error.message}`);
    }
  };
  const equal = (what, got, want) => {
    if (got !== want) {
      throw new Error(`${what} is ${JSON.stringify(got)}, expected ${JSON.stringify(want)}`);
    }
  };
  // The policy a deployment sends follows its analytics settings, so its own answer says which to expect.
  let policy = SITE_CSP;
  const securityHeaders = (path, headers) => {
    equal(`${path} Content-Security-Policy`, headers.get("content-security-policy"), policy);
    equal(`${path} X-Content-Type-Options`, headers.get("x-content-type-options"), "nosniff");
    equal(`${path} Referrer-Policy`, headers.get("referrer-policy"), "no-referrer");
    equal(`${path} Server`, headers.get("server"), null);
    // A proxy in front adds Via, and the site says nothing of what serves it.
    equal(`${path} Via`, headers.get("via"), null);
  };
  // The page says the same in its own <meta>, which is all a host with no headers can send.
  const securityMeta = (path, html) => {
    equal(`${path} policy <meta>`, metaContents(html, "http-equiv", "Content-Security-Policy").join("|"), META_CSP);
    equal(`${path} referrer <meta>`, metaContents(html, "name", "referrer").join("|"), "no-referrer");
  };

  await waitFor(baseUrl, timeoutMs);

  await check("GET /analytics.json says whether visits are counted", async () => {
    const answer = await get(baseUrl, "/analytics.json");
    equal("/analytics.json status", answer.status, 200);
    equal("/analytics.json type", (answer.headers.get("content-type") ?? "").split(";")[0], "application/json");
    const said = JSON.parse(answer.text);
    const settings = readSettings(said);
    if (settings) {
      policy = allowing(SITE_CSP, originOf(settings.scriptUrl));
    }
    if (!dev) {
      equal("/analytics.json Cache-Control", answer.headers.get("cache-control"), "no-cache");
      securityHeaders("/analytics.json", answer.headers);
    }
    // A wrong setting leaves analytics off, which is no fault of the site.
    if (said === "invalid") {
      return "off: a setting is wrong";
    }
    if (settings === undefined) {
      throw new Error(`/analytics.json says ${answer.text.trim()}`);
    }
    return settings === null ? "off" : `on, by ${settings.scriptUrl}`;
  });

  let home = "";
  const shots = {};
  for (const { path, lang } of PAGES) {
    await check(`GET ${path} is the ${lang} page`, async () => {
      const page = await get(baseUrl, path);
      equal(`${path} status`, page.status, 200);
      equal(`${path} type`, (page.headers.get("content-type") ?? "").split(";")[0], "text/html");
      equal(`${path} <html lang>`, langOf(page.text), lang);
      if (!dev) {
        securityHeaders(path, page.headers);
        securityMeta(path, page.text);
        equal(`${path} Cache-Control`, page.headers.get("cache-control"), "no-cache");
      }
      if (path === "/") {
        home = page.text;
      }
      shots[path] = page.text;
    });
  }

  await check("the language script is a classic script", async () => {
    const attributes = classicScript(home);
    const src = /src="([^"]*)"/.exec(attributes ?? "")?.[1];
    if (!src) {
      throw new Error("the home page names no classic script");
    }
    const script = await get(baseUrl, src);
    equal(`${src} status`, script.status, 200);
    if (!/javascript/.test(script.headers.get("content-type") ?? "")) {
      throw new Error(`${src} is ${script.headers.get("content-type")}`);
    }
    if (!script.text.startsWith("(function(){") || /(^|[;{}\s])(import|export)[\s{*("']/.test(script.text)) {
      throw new Error(`${src} is not one self-contained function`);
    }
    if (!dev) {
      equal(`${src} Cache-Control`, script.headers.get("cache-control"), "public, max-age=31536000, immutable");
    }
    return src;
  });

  // The release data is asked of GitHub when the site is built, one client at a time, so each card says where its own came from.
  // A release that lacks a file still builds, so a page may link fewer files than the table has.
  await check("the Downloads pages link files of the releases they name", async () => {
    const expected = Object.values(wanted).flatMap((client) => Object.values(client).flat()).length;
    const notes = [];
    for (const path of ["/downloads/", "/en/downloads/"]) {
      const facts = pageFacts((await get(baseUrl, path)).text);
      const urls = [...new Set(facts.downloads.map((link) => link.href))];
      if (urls.length < 1 || urls.length > expected) {
        throw new Error(`${path} links ${urls.length} files, expected from 1 to ${expected}`);
      }
      for (const url of urls) {
        if (!/^https:\/\/github\.com\/conectionist\/(romanian_whist_desktop|romanian_whist_terminal)\/releases\/download\/v\d+\.\d+\.\d+\//.test(url)) {
          throw new Error(`${path} links ${url}, which is no file of a release`);
        }
      }
      equal(`${path} badges`, facts.badges.length, 2);
      for (const badge of facts.badges) {
        if (!/^v\d+\.\d+\.\d+$/.test(badge)) {
          throw new Error(`${path} has the badge ${JSON.stringify(badge)}`);
        }
      }
      equal(`${path} cards with a source`, facts.sources.length, 2);
      for (const source of facts.sources) {
        if (source !== "live" && source !== "fallback") {
          throw new Error(`${path} has a card from ${JSON.stringify(source)}, not live or fallback`);
        }
      }
      notes.push(`${path} ${urls.length} of ${expected} files, desktop ${facts.badges[0]} from ${facts.sources[0]}, terminal ${facts.badges[1]} from ${facts.sources[1]}`);
    }
    return notes.join("; ");
  });

  // A video player asks a server for parts of a file, so each clip must answer a range as such, with its own type.
  await check("the clips answer a request for a part of them", async () => {
    const notes = [];
    for (const path of ["/screenshots/", "/en/screenshots/"]) {
      const sources = [...(shots[path] ?? "").matchAll(/<source\s+src="([^"]+)"\s+type="(video\/[a-z0-9]+)"/g)];
      if (sources.length !== 4) {
        throw new Error(`${path} names ${sources.length} video files, expected 4: a WebM and an MP4 for each of two clips`);
      }
      for (const [, src, type] of sources) {
        const answer = await getRange(baseUrl, src, "bytes=0-99");
        equal(`${src} status`, answer.status, 206);
        equal(`${src} Content-Type`, (answer.headers.get("content-type") ?? "").split(";")[0], type);
        equal(`${src} bytes`, answer.bytes, 100);
        if (!/^bytes 0-99\/\d+$/.test(answer.headers.get("content-range") ?? "")) {
          throw new Error(`${src} Content-Range is ${JSON.stringify(answer.headers.get("content-range"))}`);
        }
        if (!dev) {
          equal(`${src} Cache-Control`, answer.headers.get("cache-control"), "public, max-age=31536000, immutable");
        }
      }
      notes.push(`${path} ${sources.length} files`);
    }
    return notes.join(", ");
  });

  if (dev) {
    // The pages the sharing pictures are taken from exist only here.
    for (const lang of ["ro", "en"]) {
      await check(`GET /og-card-${lang}/ is the ${lang} card`, async () => {
        const page = await get(baseUrl, `/og-card-${lang}/`);
        equal(`/og-card-${lang}/ status`, page.status, 200);
        equal(`/og-card-${lang}/ <html lang>`, langOf(page.text), lang);
      });
    }
    return failures;
  }

  await check("the pages the sharing pictures are taken from are not in the image", async () => {
    for (const path of ["/og-card-ro/", "/og-card-en/"]) {
      equal(`${path} status`, (await get(baseUrl, path)).status, 404);
    }
  });

  for (const [path, lang, title] of [
    ["/nope", "ro", "Cartea asta nu e în pachet."],
    ["/nope/deeper/", "ro", "Cartea asta nu e în pachet."],
    ["/en/nope", "en", "This card isn&#39;t in the deck."],
    ["/en/nope/deeper/", "en", "This card isn&#39;t in the deck."],
  ]) {
    await check(`GET ${path} is the ${lang} 404 page`, async () => {
      const page = await get(baseUrl, path);
      equal(`${path} status`, page.status, 404);
      equal(`${path} <html lang>`, langOf(page.text), lang);
      if (!page.text.includes(title) && !page.text.includes(title.replace("&#39;", "'"))) {
        throw new Error(`${path} does not say ${JSON.stringify(title)}`);
      }
      if (!/<meta name="robots" content="[^"]*noindex/.test(page.text)) {
        throw new Error(`${path} is not noindex`);
      }
      securityHeaders(path, page.headers);
      securityMeta(path, page.text);
      const cache = page.headers.get("cache-control") ?? "";
      if (KEPT.test(cache)) {
        throw new Error(`${path} would be kept by a cache: ${cache}`);
      }
    });
  }

  await check("the hashed files are kept for a year", async () => {
    const files = [...new Set([...home.matchAll(/(?:href|src)="(\/_astro\/[^"]+)"/g)].map(([, file]) => file))];
    if (files.length < 4) {
      throw new Error(`the home page names only ${files.length} files under /_astro/`);
    }
    for (const file of files) {
      const answer = await get(baseUrl, file);
      equal(`${file} status`, answer.status, 200);
      equal(`${file} Cache-Control`, answer.headers.get("cache-control"), "public, max-age=31536000, immutable");
      securityHeaders(file, answer.headers);
    }
    return `${files.length} files`;
  });

  await check("the other files are kept for an hour", async () => {
    for (const [file, type] of [
      ["/favicon.ico", /icon/],
      ["/favicon.svg", /svg/],
      ["/sitemap-index.xml", /xml/],
      ["/robots.txt", /text\/plain/],
      ["/og/ro.jpg", /^image\/jpeg$/],
      ["/og/en.jpg", /^image\/jpeg$/],
      ["/licenses/playfair-display-OFL.txt", /text\/plain/],
    ]) {
      const answer = await get(baseUrl, file);
      equal(`${file} status`, answer.status, 200);
      if (!type.test(answer.headers.get("content-type") ?? "")) {
        throw new Error(`${file} is ${answer.headers.get("content-type")}`);
      }
      equal(`${file} Cache-Control`, answer.headers.get("cache-control"), "public, max-age=3600");
    }
  });

  await check("a page is compressed for a browser that asks", async () => {
    const page = await get(baseUrl, "/", { "Accept-Encoding": "gzip" });
    equal("/ Content-Encoding", page.headers.get("content-encoding"), "gzip");
  });

  await check("an address without its last slash is sent to the one with it", async () => {
    const answer = await get(baseUrl, "/en/downloads");
    if (answer.status < 300 || answer.status > 399) {
      throw new Error(`/en/downloads answered ${answer.status}`);
    }
    equal("/en/downloads Location", new URL(answer.headers.get("location") ?? "", baseUrl).pathname, "/en/downloads/");
  });

  for (const path of ["/nope", "/en/nope"]) {
    await check(`the 404 page for ${path} is compressed for a browser that asks`, async () => {
      const page = await get(baseUrl, path, { "Accept-Encoding": "gzip" });
      equal(`${path} status`, page.status, 404);
      equal(`${path} Content-Encoding`, page.headers.get("content-encoding"), "gzip");
    });
  }

  return failures;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { values } = parseArgs({ options: { url: { type: "string" }, dev: { type: "boolean" }, timeout: { type: "string", default: "30" } } });
  if (!values.url) {
    console.error("Usage: node tools/smoke.mjs --url http://127.0.0.1:8000 [--dev] [--timeout seconds]");
    process.exit(2);
  }
  const failures = await checkSite(values.url, { dev: values.dev, timeoutMs: Number(values.timeout) * 1000 });
  console.log(failures === 0 ? "All checks passed." : `${failures} checks failed.`);
  process.exit(failures === 0 ? 0 : 1);
}
