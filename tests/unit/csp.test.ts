import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { META_CSP, SITE_CSP } from "../../src/data/csp";

it("the Caddyfile sends the site's content-security-policy, once", () => {
  const caddyfile = readFileSync(new URL("../../deploy/Caddyfile", import.meta.url), "utf8");
  const sent = [...caddyfile.matchAll(/Content-Security-Policy[ \t]+"([^"]*)"/g)].map(([, policy]) => policy);
  expect(sent).toEqual([SITE_CSP]);
});

it("the policy allows nothing inline and nothing from elsewhere", () => {
  expect(SITE_CSP).not.toMatch(/unsafe|data:|https?:|\*/);
  expect(SITE_CSP).toContain("form-action 'none'");
});

it("the <meta> says what the header says, less frame-ancestors, which a <meta> ignores", () => {
  const directives = (policy: string) => policy.split("; ");
  expect(directives(META_CSP)).toEqual(directives(SITE_CSP).filter((directive) => directive !== "frame-ancestors 'none'"));
  expect(META_CSP).not.toContain("frame-ancestors");
  expect(directives(SITE_CSP)).toHaveLength(directives(META_CSP).length + 1);
});
