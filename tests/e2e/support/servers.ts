/** Where the tests' two servers listen, and the base path of the build for GitHub Pages. */
export const sitePort = Number(process.env.SITE_PORT ?? 4321);
export const pagesPort = Number(process.env.PAGES_PORT ?? 4322);
export const pagesOrigin = `http://127.0.0.1:${pagesPort}`;
export const PAGES_BASE = "/romanian_whist_site/";
