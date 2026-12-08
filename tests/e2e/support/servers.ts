/**
 * Where the tests' server listens. Not the dev server's port, so the tests run while it is up.
 */
export const sitePort = Number(process.env.SITE_PORT ?? 4391);
