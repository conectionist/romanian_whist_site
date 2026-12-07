import type { APIRoute } from "astro";
import { assetPath } from "../i18n";

// On GitHub Pages crawlers ignore this, since they read only the root of a host; it is for a site with a host of its own.
export const GET: APIRoute = ({ site }) => {
  const sitemap = new URL(assetPath("/sitemap-index.xml"), site).href;
  return new Response(`User-agent: *\nAllow: /\n\nSitemap: ${sitemap}\n`, {
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
};
