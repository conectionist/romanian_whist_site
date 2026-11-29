import { describe, expect, it } from "vitest";
import { chooseLanguage, isCrawler, placeFromTimeZone, type Visit } from "../../src/scripts/language-choice";

const CHROME = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Safari/537.36";
const SAFARI = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.1 Safari/605.1.15";
const FIREFOX = "Mozilla/5.0 (X11; Linux x86_64; rv:145.0) Gecko/20100101 Firefox/145.0";
const HEADLESS = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/142.0.0.0 Safari/537.36";
const CUBOT_WEBVIEW =
  "Mozilla/5.0 (Linux; Android 13; CUBOT NOTE 21 Build/TP1A.220624.014; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/142.0.0.0 Mobile Safari/537.36";
const GOOGLEBOT = "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)";
const BINGBOT = "Mozilla/5.0 (compatible; bingbot/2.0; +http://www.bing.com/bingbot.htm)";
const FACEBOOK = "facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)";
const SOME_BOT = "ExampleCo-Bot/1.0 (+https://example.org/about)";

function visit(changes: Partial<Visit> = {}): Visit {
  return { pageLang: "ro", twin: "/en/", userAgent: CHROME, firstPage: true, pick: null, timeZone: "America/New_York", ...changes };
}

describe("placeFromTimeZone", () => {
  it.each([
    ["Europe/Bucharest", "home"],
    ["Europe/Chisinau", "home"],
    ["Europe/Tiraspol", "home"],
    ["europe/bucharest", "home"],
    ["Europe/London", "abroad"],
    ["America/New_York", "abroad"],
    ["Mars/Olympus_Mons", "abroad"],
    ["UTC", "unknown"],
    ["Etc/UTC", "unknown"],
    ["Etc/GMT-3", "unknown"],
    ["GMT", "unknown"],
    ["", "unknown"],
    [undefined, "unknown"],
    [null, "unknown"],
  ] as const)("%s is %s", (zone, place) => {
    expect(placeFromTimeZone(zone)).toBe(place);
  });
});

describe("isCrawler", () => {
  it.each([GOOGLEBOT, BINGBOT, FACEBOOK, SOME_BOT, "Slackbot-LinkExpanding 1.0 (+https://api.slack.com/robots)", "Twitterbot/1.0", "my crawler", "a spider/2"])(
    "%s is a crawler",
    (userAgent) => {
      expect(isCrawler(userAgent)).toBe(true);
    },
  );

  it.each([CHROME, SAFARI, FIREFOX, HEADLESS, CUBOT_WEBVIEW, ""])("%s is not a crawler", (userAgent) => {
    expect(isCrawler(userAgent)).toBe(false);
  });
});

describe("chooseLanguage", () => {
  describe("by time zone, on the first page, with no pick", () => {
    it.each([
      ["Europe/Bucharest", "ro", null],
      ["Europe/Chisinau", "ro", null],
      ["Europe/Bucharest", "en", "/"],
      ["Europe/Chisinau", "en", "/"],
      ["Europe/London", "ro", "/en/"],
      ["America/New_York", "ro", "/en/"],
      ["Mars/Olympus_Mons", "ro", "/en/"],
      ["Europe/London", "en", null],
      ["America/New_York", "en", null],
      ["UTC", "ro", null],
      ["UTC", "en", null],
      ["Etc/UTC", "ro", null],
      ["Etc/GMT-3", "en", null],
      [undefined, "ro", null],
      [undefined, "en", null],
      [null, "en", null],
    ] as const)("%s on a %s page gives %s", (timeZone, pageLang, expected) => {
      const twin = pageLang === "ro" ? "/en/" : "/";
      expect(chooseLanguage(visit({ timeZone, pageLang, twin }))).toBe(expected);
    });
  });

  describe("a stored pick wins over every location", () => {
    for (const timeZone of ["Europe/Bucharest", "America/New_York", "UTC", undefined]) {
      it.each([
        ["ro", "ro", null],
        ["ro", "en", "/"],
        ["en", "en", null],
        ["en", "ro", "/en/"],
      ] as const)(`${timeZone}: a pick of %s on a %s page gives %s`, (pick, pageLang, expected) => {
        const twin = pageLang === "ro" ? "/en/" : "/";
        expect(chooseLanguage(visit({ timeZone, pick, pageLang, twin }))).toBe(expected);
      });
    }
  });

  it.each([GOOGLEBOT, BINGBOT, FACEBOOK, SOME_BOT])("a crawler stays: %s", (userAgent) => {
    expect(chooseLanguage(visit({ userAgent }))).toBeNull();
    expect(chooseLanguage(visit({ userAgent, pick: "en" }))).toBeNull();
  });

  it.each([CHROME, SAFARI, FIREFOX, HEADLESS, CUBOT_WEBVIEW])("an ordinary browser is moved: %s", (userAgent) => {
    expect(chooseLanguage(visit({ userAgent }))).toBe("/en/");
  });

  it("the first page of a visit is moved, and no other", () => {
    expect(chooseLanguage(visit({ firstPage: true }))).toBe("/en/");
    expect(chooseLanguage(visit({ firstPage: false }))).toBeNull();
    expect(chooseLanguage(visit({ firstPage: false, pick: "en" }))).toBeNull();
  });

  it("stays when the first page can't be told from the rest", () => {
    expect(chooseLanguage(visit({ firstPage: null }))).toBeNull();
    expect(chooseLanguage(visit({ firstPage: null, pick: "en" }))).toBeNull();
  });

  it("a page with no twin stays", () => {
    expect(chooseLanguage(visit({ twin: null }))).toBeNull();
    expect(chooseLanguage(visit({ twin: null, pick: "en" }))).toBeNull();
  });

  it("goes to the twin it is given, base path included", () => {
    expect(chooseLanguage(visit({ twin: "/romanian_whist_site/en/about/" }))).toBe("/romanian_whist_site/en/about/");
  });
});
