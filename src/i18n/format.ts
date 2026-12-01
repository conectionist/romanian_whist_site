import { t, type Lang } from "./index";

const locales: Record<Lang, string> = { ro: "ro-RO", en: "en-US" };

/**
 * A release's day in the page's language, "1 Dec 2026" or "1 dec. 2026". The day is the release's
 * own in UTC wherever the build runs, and the order is the same in both languages: en-US alone would
 * write the month first.
 */
export function formatDate(iso: string, lang: Lang): string {
  const parts = new Intl.DateTimeFormat(locales[lang], { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).formatToParts(new Date(iso));
  const part = (type: string) => parts.find((candidate) => candidate.type === type)?.value ?? "";
  return `${part("day")} ${part("month")} ${part("year")}`;
}

/** A file's size, decimal and rounded: "31 MB", "613 KB". */
export function formatSize(bytes: number, lang: Lang): string {
  const text = t(lang).downloads;
  const kilobytes = Math.round(bytes / 1000);
  // A size a hair under a megabyte rounds up to 1000 KB, which reads as a megabyte.
  return kilobytes >= 1000 ? text.sizeMb.replace("{n}", String(Math.round(bytes / 1_000_000))) : text.sizeKb.replace("{n}", String(kilobytes));
}
