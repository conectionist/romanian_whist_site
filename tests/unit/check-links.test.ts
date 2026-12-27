import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { en } from "../../src/i18n/en";
import { ro } from "../../src/i18n/ro";
import { META_CSP } from "../../src/data/csp";
import { KNOWN_MISSING_ANCHORS, checkSite, headProblems, newTabProblems, robotsProblems, structuredDataProblems, tags, referrerProblems } from "../../tools/check_links.mjs";

const dirs: string[] = [];

/** A link that leaves the site as the site writes it: a new tab, and the hidden phrase of the page's language. */
const away = (href: string, lang: "ro" | "en" = "ro", words = "z") =>
  `<a href="${href}" target="_blank" rel="noopener">${words}<span class="visually-hidden" lang="${lang}"> ${lang === "ro" ? ro.newTab : en.newTab}</span></a>`;

const POLICY = `<meta http-equiv="Content-Security-Policy" content="${META_CSP}">`;
const REFERRER = '<meta name="referrer" content="no-referrer">';

const LOCALE = { ro: "ro_RO", en: "en_GB" };

const robots = (base = "/") => `User-agent: *\nAllow: /\n\nSitemap: http://x.test${base}sitemap-index.xml\n`;
const ROBOTS = robots();

/** The sharing tags of a page at `own` by name, with the changes a case wants: a name given as null leaves that tag out. */
function sharingTags(lang: "ro" | "en", own: string, base = "/", changes: Record<string, string | null> = {}): Record<string, string> {
  const other = lang === "ro" ? "en" : "ro";
  const values: Record<string, string | null> = {
    "og:type": "website",
    "og:site_name": "Whist",
    "og:title": "Whist",
    "og:description": "A game",
    "og:url": `http://x.test${own}`,
    "og:image": `http://x.test${base}og/${lang}.jpg`,
    "og:image:width": "1200",
    "og:image:height": "630",
    "og:image:alt": "Whist. A line",
    "og:locale": LOCALE[lang],
    "og:locale:alternate": LOCALE[other],
    "twitter:card": "summary_large_image",
    "twitter:image:alt": "Whist. A line",
    ...changes,
  };
  return Object.fromEntries(
    Object.entries(values)
      .filter(([, value]) => value !== null)
      .map(([name, value]) => [name, `<meta ${name.startsWith("twitter:") ? "name" : "property"}="${name}" content="${value}">`]),
  );
}

const sharing = (...args: Parameters<typeof sharingTags>) => Object.values(sharingTags(...args)).join("");

/** A page at `own` whose other language is at `twin`, with the language script under `base`. */
function page(lang: "ro" | "en", own: string, twin: string, body: string, base = "/"): string {
  const english = lang === "en" ? own : twin;
  return `<!doctype html><html lang="${lang}"><head><meta charset="utf-8">${POLICY}${REFERRER}${sharing(lang, own, base)}
    <link rel="alternate" hreflang="${lang}" href="http://x.test${own}">
    <link rel="alternate" hreflang="${lang === "ro" ? "en" : "ro"}" href="http://x.test${twin}">
    <link rel="alternate" hreflang="x-default" href="http://x.test${english}">
    <script src="${base}language.js"></script></head><body>${body}</body></html>`;
}

function site(files: Record<string, string>): string {
  const dir = mkdtempSync(join(tmpdir(), "check-links-"));
  dirs.push(dir);
  for (const [name, content] of Object.entries({ "language.js": "(function(){})();", "og/ro.jpg": "ro", "og/en.jpg": "en", "sitemap-index.xml": "<sitemapindex/>", "robots.txt": robots(), ...files })) {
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
    expect(problemsOf(`<a href="/en/">x</a><a href="/en/#top">y</a>${away("https://example.org/")}`)).toEqual([]);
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

  it("fails a JSON-LD block that is not JSON, and one that is cut short, and names the page", () => {
    for (const text of ["not json", '{"a":1', "{'a':1}"]) {
      expect(problemsOf(`<script type="application/ld+json">${text}</script>`).join("\n"), text).toContain("index.html: a JSON-LD block that is not JSON");
    }
  });

  it("reads a JSON-LD block whose < is escaped as one that is JSON", () => {
    expect(structuredDataProblems('<script type="application/ld+json">{"a":"\\u003c/script>"}</script>')).toEqual([]);
  });

  it("checks every JSON-LD block of a page, and no other script", () => {
    expect(structuredDataProblems('<script type="application/ld+json">{}</script><script>not json</script><script type="application/ld+json">no</script>')).toHaveLength(1);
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
      "robots.txt": robots("/base/"),
    });
    const problems = checkSite(dir, "/base/").problems;
    expect(problems.join("\n")).toContain("/en/ is outside the base path");
    expect(problems).toHaveLength(1);
  });
});

describe("check_links, the head of a page", () => {
  const page404 = { is404: true, lang: "ro", base: "/", exists: () => true };
  const real = { is404: false, lang: "ro", base: "/", exists: () => true };
  /** The problems of a head that has the policy first, the referrer policy and, when it is a page's, its sharing tags. */
  const head = (inner: string, context: { is404: boolean; lang: string; base: string; exists: (address: string) => boolean } = page404) =>
    headProblems(tags(`<head>${inner}</head>`), context);
  const whole = `<meta charset="utf-8">${POLICY}${REFERRER}`;

  it("passes the policy and the referrer policy first in the head", () => {
    expect(head(`${whole}<script src="/a.js"></script><link rel="icon" href="/i.ico">`)).toEqual([]);
  });

  it("fails a page with no policy <meta>", () => {
    expect(head(`${REFERRER}`).join("\n")).toContain("0 content-security-policy <meta> tags");
  });

  it("fails a policy that is not the site's", () => {
    const loose = `<meta http-equiv="Content-Security-Policy" content="${META_CSP.replace("script-src 'self'", "script-src 'self' 'unsafe-inline'")}">`;
    expect(head(`${loose}${REFERRER}`).join("\n")).toContain("not the site's policy");
  });

  it("fails the header's form of the policy, which has frame-ancestors a <meta> ignores", () => {
    expect(head(`<meta http-equiv="Content-Security-Policy" content="${META_CSP}; frame-ancestors 'none'">${REFERRER}`).join("\n")).toContain("not the site's policy");
  });

  it.each([
    ["a script", '<script src="/a.js"></script>', "<script>"],
    ["a stylesheet", '<link rel="stylesheet" href="/a.css">', "<link>"],
    ["a preload", '<link rel="preload" href="/a.woff2" as="font">', "<link>"],
    ["a style", "<style>p{}</style>", "<style>"],
  ])("fails a policy that comes after %s", (_name, before, tag) => {
    expect(head(`${before}${POLICY}${REFERRER}`).join("\n")).toContain(`comes after a ${tag}`);
  });

  it.each([
    ["a script", '<script src="/a.js"></script>', "<script>"],
    ["a stylesheet", '<link rel="stylesheet" href="/a.css">', "<link>"],
    ["a style", "<style>p{}</style>", "<style>"],
  ])("fails a referrer policy that comes after %s, in a message of its own", (_name, before, tag) => {
    const problems = head(`${POLICY}${before}${REFERRER}`);
    expect(problems).toEqual([`its referrer <meta> comes after a ${tag}, whose request it then does not cover`]);
  });

  it("passes the referrer policy straight after the policy", () => {
    expect(head(`${POLICY}${REFERRER}<script src="/a.js"></script>`)).toEqual([]);
  });

  it("fails a policy that is there twice", () => {
    expect(head(`${POLICY}${POLICY}${REFERRER}`).join("\n")).toContain("2 content-security-policy <meta> tags");
  });

  it("fails a page with no referrer <meta>, one twice, and one that sends a referrer", () => {
    expect(head(POLICY).join("\n")).toContain("0 referrer <meta> tags");
    expect(head(`${POLICY}${REFERRER}${REFERRER}`).join("\n")).toContain("2 referrer <meta> tags");
    expect(head(`${POLICY}<meta name="referrer" content="origin">`).join("\n")).toContain('not "no-referrer"');
  });

  it("is run on every page of a site, and names the page", () => {
    const bare = page("ro", "/", "/en/", "").replace(POLICY, "");
    const dir = site({ "index.html": bare, "en/index.html": page("en", "/en/", "/", "") });
    expect(checkSite(dir, "/").problems).toEqual(["index.html: 0 content-security-policy <meta> tags, where the site has one"]);
  });

  describe("on the tags that a page is shared by", () => {
    const names = Object.keys(sharingTags("ro", "/"));

    it("passes the whole set, in either language", () => {
      expect(head(`${whole}${sharing("ro", "/")}`, real)).toEqual([]);
      expect(head(`${whole}${sharing("en", "/en/")}`, { ...real, lang: "en" })).toEqual([]);
    });

    it("has the thirteen tags the plan names", () => {
      expect(names).toHaveLength(13);
    });

    it.each(names)("fails a page with no %s", (name) => {
      expect(head(`${whole}${sharing("ro", "/", "/", { [name]: null })}`, real).join("\n")).toContain(`0 ${name} <meta> tags`);
    });

    it.each(names)("fails a page with %s twice", (name) => {
      expect(head(`${whole}${sharing("ro", "/")}${sharingTags("ro", "/")[name]}`, real).join("\n")).toContain(`2 ${name} <meta> tags`);
    });

    it.each(names)("fails a page whose %s is empty", (name) => {
      expect(head(`${whole}${sharing("ro", "/", "/", { [name]: "" })}`, real).join("\n")).toContain(`its ${name} <meta> is empty`);
    });

    it("fails a Twitter tag written with property, and an Open Graph tag written with name", () => {
      const wrong = sharing("ro", "/").replace('property="og:type"', 'name="og:type"').replace('name="twitter:card"', 'property="twitter:card"');
      const problems = head(`${whole}${wrong}`, real).join("\n");
      expect(problems).toContain("0 og:type <meta> tags");
      expect(problems).toContain("0 twitter:card <meta> tags");
    });

    it("fails a locale that is not the page's language's, and an alternate that is not the other's", () => {
      expect(head(`${whole}${sharing("ro", "/", "/", { "og:locale": "en_GB", "og:locale:alternate": "ro_RO" })}`, real).join("\n")).toContain("its og:locale is \"en_GB\", where its language ro has ro_RO");
      expect(head(`${whole}${sharing("ro", "/", "/", { "og:locale:alternate": "fr_FR" })}`, real).join("\n")).toContain("its og:locale:alternate is \"fr_FR\"");
      expect(head(`${whole}${sharing("en", "/en/", "/", { "og:locale": "ro_RO" })}`, { ...real, lang: "en" }).join("\n")).toContain("where its language en has en_GB");
    });

    it("fails a picture that is not an absolute address", () => {
      expect(head(`${whole}${sharing("ro", "/", "/", { "og:image": "/og/ro.jpg" })}`, real).join("\n")).toContain("is not an absolute address");
    });

    it("reports an og:url that is not an absolute address as that, and not as a bad og:image", () => {
      for (const address of ["/", "not-an-address", "https://"]) {
        const problems = head(`${whole}${sharing("ro", "/", "/", { "og:url": address })}`, real);
        expect(problems, address).toEqual([`its og:url ${JSON.stringify(address)} is not an absolute address`]);
      }
    });

    it("reports an og:url that is not http(s) as that, and not as a bad og:image", () => {
      expect(head(`${whole}${sharing("ro", "/", "/", { "og:url": "ftp://x.test/" })}`, real)).toEqual(["its og:url ftp://x.test/ is not an http(s) address"]);
    });

    it("reports both when og:url and og:image are bad, each by its own name", () => {
      const problems = head(`${whole}${sharing("ro", "/", "/", { "og:url": "/", "og:image": "/og/ro.jpg" })}`, real).join("\n");
      expect(problems).toContain("its og:url");
      expect(problems).toContain("its og:image");
    });

    it("does not compare the picture's origin with an og:url it could not read", () => {
      expect(head(`${whole}${sharing("ro", "/", "/", { "og:url": "/", "og:image": "http://other.test/og/ro.jpg" })}`, real)).toEqual(["its og:url \"/\" is not an absolute address"]);
    });

    it("fails a picture on another origin than the page's", () => {
      expect(head(`${whole}${sharing("ro", "/", "/", { "og:image": "http://other.test/og/ro.jpg" })}`, real).join("\n")).toContain("is not on the origin of its og:url");
    });

    it("fails a picture outside the base path, and passes one inside it", () => {
      const under = { ...real, base: "/base/" };
      expect(head(`${whole}${sharing("ro", "/base/", "/base/", { "og:image": "http://x.test/og/ro.jpg" })}`, under).join("\n")).toContain("is outside the base path /base/");
      expect(head(`${whole}${sharing("ro", "/base/", "/base/")}`, under)).toEqual([]);
    });

    it("fails a picture that names no file of the build", () => {
      expect(head(`${whole}${sharing("ro", "/")}`, { ...real, exists: () => false }).join("\n")).toContain("names no file of the build");
    });

    it("fails a 404 page with any of the tags, and passes one with none", () => {
      expect(head(whole)).toEqual([]);
      const problems = head(`${whole}${sharing("ro", "/")}`).join("\n");
      expect(problems).toContain("a 404 page has the sharing tag og:title");
      expect(problems).toContain("a 404 page has the sharing tag twitter:card");
      expect(head(`${whole}<meta property="og:image" content="x">`).join("\n")).toContain("a 404 page has the sharing tag og:image");
    });

    it("checks a site's pages, the 404 pages by file name, and names the page", () => {
      const dir = site({
        "index.html": page("ro", "/", "/en/", "").replace(sharingTags("ro", "/")["og:url"], ""),
        "en/index.html": page("en", "/en/", "/", ""),
        "404.html": `<!doctype html><html lang="ro"><head>${whole}<meta name="robots" content="noindex">${sharing("ro", "/")}<script src="/language.js"></script></head></html>`,
      });
      const problems = checkSite(dir, "/").problems;
      expect(problems).toContain("index.html: 0 og:url <meta> tags, where a page has one");
      expect(problems.filter((line) => line.startsWith("404.html")).join("\n")).toContain("404.html: a 404 page has the sharing tag og:url");
    });

    it("checks the picture of a site under a base path: the file must be there", () => {
      const dir = site({
        "index.html": page("ro", "/base/", "/base/en/", "", "/base/"),
        "en/index.html": page("en", "/base/en/", "/base/", "", "/base/"),
        "robots.txt": robots("/base/"),
      });
      expect(checkSite(dir, "/base/").problems).toEqual([]);
      rmSync(join(dir, "og/ro.jpg"));
      expect(checkSite(dir, "/base/").problems).toEqual(["index.html: its og:image http://x.test/base/og/ro.jpg names no file of the build"]);
    });
  });
});

describe("check_links, robots.txt", () => {
  const found = () => true;

  it("passes the file that lets every crawler in and names the sitemap", () => {
    expect(robotsProblems(ROBOTS, "/", found)).toEqual([]);
    expect(robotsProblems("User-agent: *\r\nAllow: /\r\nSitemap: https://x.github.io/base/sitemap-index.xml\r\n", "/base/", found)).toEqual([]);
  });

  it.each([
    ["no Sitemap line", "User-agent: *\nAllow: /\n", "has 0 Sitemap lines"],
    ["two Sitemap lines", `${ROBOTS}Sitemap: http://x.test/sitemap-index.xml\n`, "has 2 Sitemap lines"],
    ["a relative address", "Sitemap: /sitemap-index.xml\n", "is not an absolute address"],
    ["an address that is not http(s)", "Sitemap: ftp://x.test/sitemap-index.xml\n", "is not an http(s) address"],
    ["the sitemap outside the base path", "Sitemap: http://x.test/sitemap-index.xml\n", "at /sitemap-index.xml, where it is at /base/sitemap-index.xml"],
    ["another file than the index", "Sitemap: http://x.test/base/sitemap-0.xml\n", "at /base/sitemap-0.xml"],
    ["a crawler kept out", `${ROBOTS}Disallow: /about/\n`, 'has "Disallow: /about/"'],
  ])("fails %s", (_name, text, message) => {
    expect(robotsProblems(text, "/base/", found).join("\n")).toContain(message);
  });

  it("passes an empty Disallow, which keeps nobody out", () => {
    expect(robotsProblems(`${ROBOTS}Disallow:\n`, "/", found)).toEqual([]);
  });

  it("fails a sitemap that is no file of the build", () => {
    expect(robotsProblems(ROBOTS, "/", () => false).join("\n")).toContain("which is no file of the build");
  });

  it("is run on a site: a missing file, and a sitemap that is missing, fail", () => {
    const dir = site({});
    expect(checkSite(dir, "/").problems).toEqual([]);
    rmSync(join(dir, "sitemap-index.xml"));
    expect(checkSite(dir, "/").problems).toEqual(["robots.txt names http://x.test/sitemap-index.xml, which is no file of the build"]);
    rmSync(join(dir, "robots.txt"));
    expect(checkSite(dir, "/").problems).toEqual(["robots.txt does not exist"]);
  });
});

describe("check_links, the links that open a new tab", () => {
  const PHRASE = { en: en.newTab, ro: ro.newTab };
  const hidden = (lang: "ro" | "en") => `<span class="visually-hidden" lang="${lang}"> ${PHRASE[lang]}</span>`;
  const download = 'href="https://github.com/o/r/releases/download/v1/game-1.0.zip" data-file="game-1.0.zip" data-size="10"';

  it("passes a link that leaves the site as the site writes it, in either language, a link inside the site, and a download", () => {
    for (const lang of ["ro", "en"] as const) {
      expect(newTabProblems(`${away("https://example.org/", lang)}<a href="/en/">x</a><a href="#top">y</a><a ${download}>get</a>`, lang, null)).toEqual([]);
    }
  });

  it.each([
    ["a link to another site with no target", '<a href="https://example.org/" rel="noopener">z</a>', 'has no target="_blank"'],
    ["a link to another site with another target", `<a href="https://example.org/" target="_self" rel="noopener">z${hidden("ro")}</a>`, 'has no target="_blank"'],
    ["a link to another site with no rel", `<a href="https://example.org/" target="_blank">z${hidden("ro")}</a>`, 'has no rel="noopener"'],
    ["a link to another site whose rel lacks noopener", `<a href="https://example.org/" target="_blank" rel="noreferrer">z${hidden("ro")}</a>`, 'has no rel="noopener"'],
    ["a link to another site with no hidden phrase", '<a href="https://example.org/" target="_blank" rel="noopener">z</a>', "does not say so"],
    ["a link whose phrase is not hidden", `<a href="https://example.org/" target="_blank" rel="noopener">z<span lang="ro"> ${ro.newTab}</span></a>`, "does not say so"],
    ["a link whose phrase is in the other language", `<a href="https://example.org/" target="_blank" rel="noopener">z${hidden("en")}</a>`, "does not say so"],
    ["a link whose phrase has no language", `<a href="https://example.org/" target="_blank" rel="noopener">z<span class="visually-hidden"> ${ro.newTab}</span></a>`, "does not say so"],
    ["a link whose phrase is something else", '<a href="https://example.org/" target="_blank" rel="noopener">z<span class="visually-hidden" lang="ro"> (a new tab)</span></a>', "does not say so"],
    ["a link inside the site with a target", '<a href="/en/" target="_blank" rel="noopener">z</a>', "does not leave the site and has a target"],
    ["a link inside the site that says it opens a new tab", `<a href="/en/">z${hidden("ro")}</a>`, "does not leave the site and says it opens a new tab"],
    ["a link to a place on the page with a target", '<a href="#top" target="_blank">z</a>', "does not leave the site and has a target"],
    ["a download with a target", `<a ${download} target="_blank" rel="noopener">get</a>`, "downloads a file and has a target"],
    ["a download that says it opens a new tab", `<a ${download}>get${hidden("ro")}</a>`, "downloads a file and says it opens a new tab"],
    ["a download that names another file", '<a href="https://github.com/o/r/releases/download/v1/game-1.0.zip" data-file="other.zip">get</a>', "which its address does not name"],
  ])("fails %s", (_name, body, message) => {
    expect(newTabProblems(body, "ro", null).join("\n")).toContain(message);
  });

  it("passes the addresses that do not leave the site, with no target and no phrase", () => {
    for (const href of ["mailto:hello@example.org", "tel:+40123456789", "ftp://example.org/file"]) {
      expect(newTabProblems(`<a href="${href}">z</a>`, "ro", null), href).toEqual([]);
      expect(newTabProblems(`<a href="${href}">z</a>`, "en", "https://x.github.io"), href).toEqual([]);
    }
  });

  it.each([
    ["a mailto: link with a target", '<a href="mailto:hello@example.org" target="_blank" rel="noopener">z</a>', "does not leave the site and has a target"],
    ["a mailto: link that says it opens a new tab", `<a href="mailto:hello@example.org">z${hidden("ro")}</a>`, "does not leave the site and says it opens a new tab"],
    ["a tel: link with a target", '<a href="tel:+40123456789" target="_blank">z</a>', "does not leave the site and has a target"],
    ["a tel: link that says it opens a new tab", `<a href="tel:+40123456789">z${hidden("ro")}</a>`, "does not leave the site and says it opens a new tab"],
  ])("fails %s", (_name, body, message) => {
    expect(newTabProblems(body, "ro", null).join("\n")).toContain(message);
  });

  it("takes a protocol-relative address as one that leaves the site, and checks it as such", () => {
    expect(newTabProblems(away("//example.org/x"), "ro", "https://x.github.io")).toEqual([]);
    expect(newTabProblems('<a href="//example.org/x">z</a>', "ro", "https://x.github.io").join("\n")).toContain('has no target="_blank"');
    expect(newTabProblems('<a href="//x.github.io/base/">z</a>', "ro", "https://x.github.io")).toEqual([]);
  });

  describe("on an address that is malformed", () => {
    it("reports a link whose address cannot be read, and names the link", () => {
      for (const href of ["https://", "http://", "//"]) {
        const problems = newTabProblems(`<a href="${href}">Broken</a>`, "ro", null);
        expect(problems, href).toHaveLength(1);
        expect(problems[0]).toContain(`the link ${href} "Broken"`);
        expect(problems[0]).toContain("an address that cannot be read");
      }
    });

    it("reports a download whose file name has a % that is not an escape, and names the link", () => {
      const problems = newTabProblems('<a href="https://github.com/o/r/releases/download/v1/game%.zip" data-file="game%.zip">Get</a>', "ro", null);
      expect(problems).toHaveLength(1);
      expect(problems[0]).toContain('the link https://github.com/o/r/releases/download/v1/game%.zip "Get"');
      expect(problems[0]).toContain("file name that cannot be read");
    });

    it("reports them from a site's pages, with the page's name, and goes on to check the rest", () => {
      const body = '<a href="https://">Broken</a><a href="https://github.com/o/r/releases/download/v1/game%.zip" data-file="game%.zip">Get</a><a href="https://example.org/x">Elsewhere</a>';
      const problems = problemsOf(body);
      expect(problems.filter((line) => line.startsWith("index.html: the link https:// \"Broken\""))).toHaveLength(1);
      expect(problems.filter((line) => line.includes("game%.zip") && line.includes("cannot be read"))).toHaveLength(1);
      expect(problems.join("\n")).toContain('the link https://example.org/x "Elsewhere" leaves the site and has no target');
    });

    it("reports an address of the site with a % that is not an escape", () => {
      const problems = problemsOf('<a href="/downloads/game%.zip">Get</a><img src="/a%zz.png">');
      expect(problems).toEqual(["index.html: /downloads/game%.zip has a % that is not an escape", "index.html: /a%zz.png has a % that is not an escape"]);
    });
  });

  describe("on a canonical link that is not an absolute address", () => {
    const withCanonical = (href: string | null) => {
      const link = href === null ? '<link rel="canonical">' : `<link rel="canonical" href="${href}">`;
      const dir = site({
        "index.html": page("ro", "/", "/en/", `${link}${away("https://example.org/")}`),
        "en/index.html": page("en", "/en/", "/", ""),
      });
      return checkSite(dir, "/").problems.filter((line) => line.startsWith("index.html"));
    };

    it.each([["a path", "/en/"], ["a word", "not-an-address"], ["an address with no host", "https://"], ["an address that is not http(s)", "mailto:hello@example.org"]])("reports %s, with the page's name", (_name, href) => {
      const problems = withCanonical(href);
      expect(problems).toHaveLength(1);
      expect(problems[0]).toBe(`index.html: its canonical link ${JSON.stringify(href)} is not an absolute http(s) address`);
    });

    it("reports a canonical link with no address", () => {
      expect(withCanonical(null)).toEqual(['index.html: its canonical link "" is not an absolute http(s) address']);
    });

    it("passes an absolute address and takes its origin as the site's", () => {
      expect(withCanonical("https://x.github.io/base/")).toEqual([]);
    });
  });

  it("names the page and the link", () => {
    const dir = site({ "index.html": page("ro", "/", "/en/", '<a href="https://example.org/x">Elsewhere</a>'), "en/index.html": page("en", "/en/", "/", "") });
    const problems = checkSite(dir, "/").problems.filter((line) => line.startsWith("index.html"));
    expect(problems.length).toBeGreaterThan(0);
    expect(problems[0]).toContain('the link https://example.org/x "Elsewhere"');
  });

  it("takes an address of the site's own origin for a link inside the site, and any other origin for a link away", () => {
    expect(newTabProblems('<a href="https://x.github.io/base/en/">z</a>', "ro", "https://x.github.io")).toEqual([]);
    expect(newTabProblems('<a href="https://x.github.io/base/en/" target="_blank">z</a>', "ro", "https://x.github.io").join("\n")).toContain("does not leave the site and has a target");
    expect(newTabProblems('<a href="https://x.github.io.example.org/">z</a>', "ro", "https://x.github.io").join("\n")).toContain('has no target="_blank"');
  });

  it("works for the build with a base path, whose site address differs", () => {
    const body = `<a href="/base/en/">in</a>${away("https://example.org/")}`;
    const dir = site({
      "index.html": page("ro", "/base/", "/base/en/", `<link rel="canonical" href="https://x.github.io/base/">${body}`, "/base/"),
      "en/index.html": page("en", "/base/en/", "/base/", "", "/base/"),
    });
    expect(checkSite(dir, "/base/").problems.filter((line) => line.startsWith("index.html"))).toEqual([]);
  });

  it("is not made to look for the phrase on a page that is in no language the site has", () => {
    expect(newTabProblems('<a href="https://example.org/">z</a>', "fr", null)).toEqual([]);
  });
});

describe("check_links, what a link sends along", () => {
  const game = '<a href="https://online.ewhist.ro/?lang=ro" target="_blank" rel="noopener" referrerpolicy="origin">z</a>';

  it("passes a link to the game that sends the site's origin, and any other link that says nothing of it", () => {
    expect(referrerProblems(`${game}<a href="https://example.org/">x</a><a href="/en/">y</a><a href="#top">w</a>`)).toEqual([]);
  });

  it.each([
    ["a link to the game with no policy", '<a href="https://online.ewhist.ro/?lang=en">z</a>', "has no referrerpolicy"],
    ["a link to the game with another", '<a href="https://online.ewhist.ro/" referrerpolicy="unsafe-url">z</a>', "has no referrerpolicy"],
    ["another site's link with the game's", '<a href="https://github.com/o/r" referrerpolicy="origin">z</a>', "only a link to the game"],
    ["a page's link with one", '<a href="/en/" referrerpolicy="origin">z</a>', "only a link to the game"],
    ["a host that only starts like the game's", '<a href="https://online.ewhist.ro.example/" referrerpolicy="origin">z</a>', "only a link to the game"],
  ])("fails %s", (_name, body, message) => {
    expect(referrerProblems(body).join("\n")).toContain(message);
  });

  it("is run on a site's pages, and names the page", () => {
    expect(problemsOf('<a href="/en/" referrerpolicy="origin">x</a>').join("\n")).toContain("index.html: the link /en/ has a referrerpolicy");
  });
});
