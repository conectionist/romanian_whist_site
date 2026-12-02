/** The attributes of a link that leaves the site: it opens in a new tab, which has no hold on the page that opened it. */
export const newTab = { target: "_blank", rel: "noopener" } as const;

/** Whether an address leaves the site: the site's own addresses are paths from its root. */
export function leavesSite(href: string): boolean {
  return /^([a-z][a-z0-9+.-]*:|\/\/)/i.test(href);
}
