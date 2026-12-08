import { languages, otherLang, t, type Lang } from "../i18n";
import { links } from "./links";
import { systems } from "./release-files";
import { repos } from "./repos";

/** The addresses a page's data names, absolute: a search engine reads them away from the page. */
export interface Addresses {
  home: string;
  downloads: string;
  image: string;
}

/** What Home says of the game to a search engine, as schema.org's VideoGame, in the page's language. */
export function videoGame(lang: Lang, at: Addresses) {
  const text = t(lang);
  return {
    "@context": "https://schema.org",
    "@type": "VideoGame",
    name: text.brand,
    alternateName: t(otherLang(lang)).brand,
    description: text.descriptions.home,
    url: at.home,
    image: at.image,
    inLanguage: [...languages],
    gamePlatform: [...systems.map((system) => text.downloads.os[system]), text.clients.browser],
    numberOfPlayers: { "@type": "QuantitativeValue", minValue: 2, maxValue: 6 },
    isAccessibleForFree: true,
    license: [...new Set(repos.map((repo) => links.licences[repo.licence]))],
    downloadUrl: at.downloads,
    potentialAction: { "@type": "PlayAction", target: links.game[lang] },
  };
}

/** The data as the text of a <script>: a "<" is escaped, so that nothing in it can close the tag. */
export function jsonForScript(data: unknown): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}
