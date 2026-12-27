/** The attributes of a link that leaves the site: it opens in a new tab, which has no hold on the page that opened it. */
export const newTab = { target: "_blank", rel: "noopener" } as const;

/** For a link to the game: it sends the site's origin and nothing more, which tells the game where a visitor came from. */
export const gameTab = { ...newTab, referrerpolicy: "origin" } as const;

/** What a link takes in a list that mixes the site's pages, the game and other places. */
export function tabAttributes(href: string, gameHref: string, siteOrigin: string | null) {
  if (!leavesSite(href, siteOrigin)) {
    return {};
  }
  return href === gameHref ? gameTab : newTab;
}

/**
 * Whether a link leaves the site: its address is an http(s) address, protocol-relative ones included, on another
 * origin than the site's, which `URL.origin` writes. A path, mailto: and tel: stay, and with no origin given
 * every http(s) address leaves. Pages and the build check both ask this, so that they cannot disagree.
 */
export function leavesSite(href: string, siteOrigin: string | null): boolean {
  if (!/^(https?:)?\/\//i.test(href)) {
    return false;
  }
  try {
    // A protocol-relative address takes the site's scheme, as a browser gives it.
    return new URL(href, siteOrigin ?? "https://site.invalid").origin !== siteOrigin;
  } catch {
    // An address that cannot be read goes nowhere; the build check reports it.
    return false;
  }
}
