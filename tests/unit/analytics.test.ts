import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { en } from "../../src/i18n/en";
import { ro } from "../../src/i18n/ro";
import { originOf, readSettings } from "../../src/scripts/analytics-settings";
import { REFERRER_KEY, keepReferrer, referrerToShow, takeReferrer } from "../../src/scripts/referrer";

const read = (path: string) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");

const SCRIPT = "https://rybbit.example.org/api/script.js";

const GOOD = [
  ["abc-12_Z", SCRIPT],
  ["7", "https://rybbit.example.org:8443/script.js"],
  ["a", "https://a-b.example.org/x.y~z/_-/script.js"],
] as const;

const BAD_IDS = ["", " ", "a b", 'a"b', "a.b", "{env.HOME}", "a\n"];

const BAD_URLS = [
  "",
  "http://rybbit.example.org/api/script.js",
  "//rybbit.example.org/script.js",
  "https:///script.js",
  "https://rybbit.example.org",
  "https://rybbit.example.org/api/other.js",
  "https://rybbit.example.org/script.js/",
  "https://rybbit.example.org/api/myscript.js",
  `${SCRIPT}?site=1`,
  `${SCRIPT}#a`,
  `${SCRIPT}\n`,
  ` ${SCRIPT}`,
  "https://user@rybbit.example.org/script.js",
  "https://rybbit.example.org:x/script.js",
  "https://*.example.org/script.js",
  "https://rybbit.example.org/a b/script.js",
  "https://rybbit.example.org/%22/script.js",
  `https://a.example/"; script-src *; "/script.js`,
  "https://a.example/';/script.js",
];

const BAD_PAIRS: readonly (readonly [string, string])[] = [
  ...BAD_IDS.map((id) => [id, SCRIPT] as const),
  ...BAD_URLS.map((url) => ["abc", url] as const),
  [`abc ${SCRIPT}`, ""],
  ["", `abc ${SCRIPT}`],
];

describe("readSettings", () => {
  it.each(GOOD)("takes the id %s with %s", (siteId, scriptUrl) => {
    expect(readSettings({ siteId, scriptUrl })).toEqual({ siteId, scriptUrl });
  });

  it("says off for null", () => {
    expect(readSettings(null)).toBeNull();
  });

  it.each([
    ["the server's word for wrong settings", "invalid"],
    ["nothing", undefined],
    ["a number", 1],
    ["true", true],
    ["a list", [{ siteId: "abc", scriptUrl: SCRIPT }]],
    ["an empty object", {}],
    ["an id alone", { siteId: "abc" }],
    ["a URL alone", { scriptUrl: SCRIPT }],
    ["a number for an id", { siteId: 7, scriptUrl: SCRIPT }],
    ["a list for a URL", { siteId: "abc", scriptUrl: [SCRIPT] }],
    ["a key too many", { siteId: "abc", scriptUrl: SCRIPT, more: 1 }],
  ])("refuses %s", (_name, answer) => {
    expect(readSettings(answer)).toBeUndefined();
  });

  it.each(BAD_PAIRS)("refuses the id %j with %j", (siteId, scriptUrl) => {
    expect(readSettings({ siteId, scriptUrl })).toBeUndefined();
  });
});

describe("originOf", () => {
  it("is the scheme, the host and the port as the address writes them", () => {
    expect(originOf(SCRIPT)).toBe("https://rybbit.example.org");
    expect(originOf("https://Rybbit.example.org:443/a/script.js")).toBe("https://Rybbit.example.org:443");
  });
});

describe("the Caddyfile's reading of the two variables", () => {
  const caddyfile = read("deploy/Caddyfile");
  const row = /"~(\^[^"]*\$)" " \$\{2\}" `([^`]*)`/.exec(caddyfile);
  const pattern = new RegExp(row![1]);
  // What Caddy makes of a row that matches: its template writes a group as ${1}, and replace() as $1.
  const answer = (input: string) => input.replace(pattern, row![2].replace(/\$\{(\d)\}/g, "$$$1"));

  it.each(GOOD)("takes the id %s with %s, and says of them what the page reads", (siteId, scriptUrl) => {
    const input = `${siteId} ${scriptUrl}`;
    expect(pattern.test(input)).toBe(true);
    expect(readSettings(JSON.parse(answer(input)))).toEqual({ siteId, scriptUrl });
    expect(input.replace(pattern, "$2")).toBe(originOf(scriptUrl));
  });

  // The same values as the page's own check refuses.
  it.each(BAD_PAIRS)("refuses the id %j with %j", (siteId, scriptUrl) => {
    expect(pattern.test(`${siteId} ${scriptUrl}`)).toBe(false);
  });

  it("says off for two empty variables, and calls anything else that the row refuses invalid", () => {
    expect(caddyfile).toContain('" " "" "null"');
    expect(caddyfile).toContain('default "" `"invalid"`');
    expect(pattern.test(" ")).toBe(false);
  });
});

describe("the build's own answer", () => {
  it("says analytics is off, for a server that sends none of its own", () => {
    expect(JSON.parse(read("public/analytics.json"))).toBeNull();
  });
});

describe("the compose files", () => {
  it.each(["compose.yaml", "deploy/docker-compose.yml"])("%s passes both variables on to the site, empty when unset", (file) => {
    const site = /^ {2}site:\n([\s\S]*?)(?=^ {2}\S|^\S|(?![\s\S]))/m.exec(read(file))?.[1];
    const environment = /^ {4}environment:\n((?: {6}.*\n)+)/m.exec(site ?? "")?.[1];
    expect(environment).toContain("RYBBIT_SITE_ID: ${RYBBIT_SITE_ID:-}\n");
    expect(environment).toContain("RYBBIT_SCRIPT_URL: ${RYBBIT_SCRIPT_URL:-}\n");
  });

  it("the server's example settings name them, commented out", () => {
    const example = read("deploy/.env.example");
    expect(example).toContain("\n#RYBBIT_SITE_ID=\n");
    expect(example).toContain("\n#RYBBIT_SCRIPT_URL=https://rybbit.example.org/api/script.js\n");
    expect(example).not.toMatch(/^RYBBIT_/m);
  });
});

/** A tab's storage, or one that refuses every call. */
function storage(entries: Record<string, string> = {}, refused = false): () => Storage {
  const kept = new Map(Object.entries(entries));
  const call = <T>(run: () => T): T => {
    if (refused) {
      throw new Error("refused");
    }
    return run();
  };
  const fake = {
    getItem: (key: string) => call(() => kept.get(key) ?? null),
    setItem: (key: string, value: string) => call(() => void kept.set(key, value)),
    removeItem: (key: string) => call(() => void kept.delete(key)),
  };
  return () => fake as unknown as Storage;
}

describe("the referrer of a visitor who is moved", () => {
  it("is kept, and taken once", () => {
    const tab = storage();
    keepReferrer(tab, "https://search.example/");
    expect(tab().getItem(REFERRER_KEY)).toBe("https://search.example/");
    expect(takeReferrer(tab)).toBe("https://search.example/");
    expect(takeReferrer(tab)).toBeNull();
  });

  it("is not kept when there is none", () => {
    const tab = storage();
    keepReferrer(tab, "");
    expect(tab().getItem(REFERRER_KEY)).toBeNull();
  });

  it("is lost, and nothing is thrown, when the storage refuses its calls or itself", () => {
    const gone = (): Storage => {
      throw new Error("SecurityError");
    };
    for (const tab of [storage({}, true), gone]) {
      expect(() => keepReferrer(tab, "https://search.example/")).not.toThrow();
      expect(takeReferrer(tab)).toBeNull();
    }
  });

  it.each(["https://search.example/", "http://search.example/a?b=1", "HTTPS://Search.example/"])("shows %s when the page has none of its own", (kept) => {
    expect(referrerToShow("", kept)).toBe(kept);
  });

  it.each([
    ["the page has its own", "https://other.example/", "https://search.example/"],
    ["none was kept", "", null],
    ["an empty one was kept", "", ""],
    ["it is no web address", "", "android-app://com.example/"],
    ["it is a script", "", "javascript:alert(1)"],
    ["it has no scheme", "", "search.example"],
  ])("shows nothing in its place when %s", (_name, own, kept) => {
    expect(referrerToShow(own, kept)).toBeNull();
  });
});

describe("About's sentence on counting visits", () => {
  it.each([
    ["en", en.about.credits.visits, "Visits"],
    ["ro", ro.about.credits.visits, "Vizite"],
  ])("%s has one place for Rybbit's host", (_lang, visits, label) => {
    expect(visits.label).toBe(label);
    expect(visits.text.split("{host}")).toHaveLength(2);
  });
});
