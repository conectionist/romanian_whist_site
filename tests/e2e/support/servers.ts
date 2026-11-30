import { PAGES_BASE_PATH } from "../../../tools/pages.mjs";

/**
 * Where the tests' two servers listen. Not the dev server's port, so the tests run while it is up.
 */
export const sitePort = Number(process.env.SITE_PORT ?? 4391);
export const pagesPort = Number(process.env.PAGES_PORT ?? 4392);
export const pagesOrigin = `http://127.0.0.1:${pagesPort}`;
export const PAGES_BASE = PAGES_BASE_PATH;
