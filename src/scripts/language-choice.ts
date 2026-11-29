import type { Lang } from "../i18n";

/** Where the visitor's own pick of a language is kept, in localStorage. */
export const PICK_KEY = "whist-site-lang";
/** The mark that this tab has already loaded a page of the site, in sessionStorage. */
export const VISIT_KEY = "whist-site-visit";

export type Place = "home" | "abroad" | "unknown";

// Tiraspol is in the Republic of Moldova, and older systems name it instead of Chisinau.
const HOME_ZONES = new Set(["europe/bucharest", "europe/chisinau", "europe/tiraspol"]);
// A browser that hides its time zone reports one of these, and none of them is a place.
const NO_PLACE = /^(utc|gmt|uct|zulu|universal|greenwich|etc\/.*)$/;

export function placeFromTimeZone(timeZone: string | null | undefined): Place {
  const zone = (timeZone ?? "").trim().toLowerCase();
  if (zone === "" || NO_PLACE.test(zone)) {
    return "unknown";
  }
  return HOME_ZONES.has(zone) ? "home" : "abroad";
}

const NAMED_CRAWLERS = new RegExp(
  [
    "googlebot|google-inspectiontool|googleother|google-extended|adsbot-google|mediapartners-google|storebot-google",
    "bingbot|duckduckbot|yandexbot|baiduspider|applebot|amazonbot|petalbot|seznambot|sogou|bytespider|ccbot",
    "ahrefsbot|semrushbot|mj12bot|dotbot|gptbot|oai-searchbot|chatgpt-user|claudebot|perplexitybot",
    "facebookexternalhit|facebot|meta-externalagent|slackbot|slack-imgproxy|twitterbot|linkedinbot|discordbot",
    "telegrambot|whatsapp|pinterestbot|redditbot|skypeuripreview|embedly|ia_archiver",
  ].join("|"),
  "i",
);
// Whole words only: "bot" inside a word, as in the Cubot phones' model names, is not a crawler.
const CRAWLER_WORDS = /\b(bot|crawler|spider)\b/i;
// A name that ends in "Bot" with a capital B, as crawlers write theirs. CUBOT and Cubot don't.
const NAME_ENDS_IN_BOT = /Bot\b/;

export function isCrawler(userAgent: string): boolean {
  return NAMED_CRAWLERS.test(userAgent) || CRAWLER_WORDS.test(userAgent) || NAME_ENDS_IN_BOT.test(userAgent);
}

export function asLang(value: string | null | undefined): Lang | null {
  return value === "ro" || value === "en" ? value : null;
}

export interface Visit {
  /** The language of the page that loaded. */
  pageLang: Lang;
  /** The path of the same page in the other language, or null when it has none. */
  twin: string | null;
  userAgent: string;
  /** Whether this is the first page the tab loads from the site; null when that can't be told. */
  firstPage: boolean | null;
  /** The language the visitor picked in the menu, if any. */
  pick: Lang | null;
  timeZone: string | null | undefined;
}

/** The path to move the visitor to, or null to stay on the page. */
export function chooseLanguage(visit: Visit): string | null {
  if (visit.twin === null) {
    return null;
  }
  if (isCrawler(visit.userAgent)) {
    return null;
  }
  if (visit.firstPage !== true) {
    return null;
  }
  let wanted = visit.pick;
  if (wanted === null) {
    const place = placeFromTimeZone(visit.timeZone);
    if (place === "unknown") {
      return null;
    }
    wanted = place === "home" ? "ro" : "en";
  }
  return wanted === visit.pageLang ? null : visit.twin;
}
