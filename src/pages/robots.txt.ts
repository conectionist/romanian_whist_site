import type { APIRoute } from "astro";
import { assetPath } from "../i18n";

// Crawlers read only the root of a host, so on GitHub Pages this is no use; it is the VPS's.
export const GET: APIRoute = ({ site }) => {
  const sitemap = new URL(assetPath("/sitemap-index.xml"), site).href;
  return new Response(`User-agent: *\nAllow: /\n\nSitemap: ${sitemap}\n`, {
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
};
