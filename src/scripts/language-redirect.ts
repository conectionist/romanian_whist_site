// Runs before the page is painted, as a classic script in <head>: it sends a visitor who landed on
// the wrong language's page to its twin, so the wrong one is never seen.
import { asLang, chooseLanguage, PICK_KEY, VISIT_KEY } from "./language-choice";

function attempt<T>(read: () => T): T | null {
  try {
    return read();
  } catch {
    return null;
  }
}

function firstPageOfVisit(): boolean | null {
  return attempt(() => {
    if (sessionStorage.getItem(VISIT_KEY) !== null) {
      return false;
    }
    sessionStorage.setItem(VISIT_KEY, "1");
    return true;
  });
}

function twinPath(pageLang: string): string | null {
  const other = pageLang === "en" ? "ro" : "en";
  const link = document.querySelector<HTMLLinkElement>(`link[rel="alternate"][hreflang="${other}"]`);
  const href = link?.getAttribute("href");
  // The path alone, so that a preview or a mirror stays on its own origin.
  return href ? attempt(() => new URL(href, location.href).pathname) : null;
}

function run(): void {
  const rule = document.currentScript?.dataset ?? {};
  const prefix = rule.englishPrefix;
  const english404 = rule.englishNotFound;
  if (prefix && english404 && location.pathname.startsWith(prefix)) {
    if (location.pathname !== english404) {
      location.replace(english404);
    }
    return;
  }

  const pageLang = asLang(document.documentElement.lang) ?? "ro";
  const target = chooseLanguage({
    pageLang,
    twin: twinPath(pageLang),
    userAgent: navigator.userAgent,
    firstPage: firstPageOfVisit(),
    pick: asLang(attempt(() => localStorage.getItem(PICK_KEY))),
    timeZone: attempt(() => Intl.DateTimeFormat().resolvedOptions().timeZone),
  });
  if (target !== null) {
    location.replace(target + location.search + location.hash);
  }
}

run();
