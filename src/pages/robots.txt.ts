import type { APIRoute } from "astro";
import { assetPath } from "../i18n";

// Crawlers read robots.txt only at the root of a host, so it counts where the site is served at the root of its own host.
export const GET: APIRoute = ({ site }) => {
  const sitemap = new URL(assetPath("/sitemap-index.xml"), site).href;
  return new Response(`User-agent: *\nAllow: /\n\nSitemap: ${sitemap}\n`, {
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
};
