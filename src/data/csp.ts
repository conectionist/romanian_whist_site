// The site's content-security-policy. Caddy sends it as a header and every built page carries it
// as a <meta>. It imports nothing, so the smoke script can read it where no package is installed.
export const SITE_CSP =
  "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self'; font-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";

/** The policy with a source added to the two directives that Rybbit's script needs: to load, and to send. */
export function allowing(policy: string, source: string): string {
  return policy.replace(/(?:script-src|connect-src) 'self'/g, `$& ${source}`);
}

// The <meta> is written at build time, before Rybbit's address is known, and a browser applies it and the header
// together: so it allows any https address, and the header, which names only Rybbit's origin, is what limits
// visitors. A <meta> ignores frame-ancestors, and Chrome logs an error for it.
export const META_CSP = allowing(SITE_CSP, "https:")
  .split("; ")
  .filter((directive) => !directive.startsWith("frame-ancestors "))
  .join("; ");
