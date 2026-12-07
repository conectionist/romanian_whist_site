import { en, type Dictionary } from "./en";
import { ro } from "./ro";

export type Lang = "ro" | "en";
export type { Dictionary };

export const languages: readonly Lang[] = ["ro", "en"];

const dictionaries: Record<Lang, Dictionary> = { ro, en };

/** Open Graph's name for each language's locale. */
export const ogLocales: Record<Lang, string> = { ro: "ro_RO", en: "en_GB" };

export function t(lang: Lang): Dictionary {
  return dictionaries[lang];
}

export function otherLang(lang: Lang): Lang {
  return lang === "ro" ? "en" : "ro";
}

function withoutTrailingSlash(base: string): string {
  return base.endsWith("/") ? base.slice(0, -1) : base;
}

/**
 * The address of a page of the site in a language: `path` is the Romanian one, such as `/` or
 * `/about/#rules`. English is under `/en`, and both are under the site's base path.
 */
export function localizedPath(lang: Lang, path: string, base: string = import.meta.env.BASE_URL): string {
  const rooted = path.startsWith("/") ? path : `/${path}`;
  return `${withoutTrailingSlash(base)}${lang === "en" ? "/en" : ""}${rooted}`;
}

/** The address of a file of the site that has no language, such as an icon in `public/`. */
export function assetPath(path: string, base: string = import.meta.env.BASE_URL): string {
  const rooted = path.startsWith("/") ? path : `/${path}`;
  return `${withoutTrailingSlash(base)}${rooted}`;
}
