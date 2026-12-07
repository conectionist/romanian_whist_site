// The site's content-security-policy. Caddy sends it as a header and every built page carries it
// as a <meta>. It imports nothing, so the smoke script can read it where no package is installed.
export const SITE_CSP =
  "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self'; font-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";

// A <meta> ignores frame-ancestors, and Chrome logs an error for it.
export const META_CSP = SITE_CSP.split("; ")
  .filter((directive) => !directive.startsWith("frame-ancestors "))
  .join("; ");
