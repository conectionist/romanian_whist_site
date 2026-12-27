import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { META_CSP, SITE_CSP, allowing } from "../../src/data/csp";

const caddyfile = readFileSync(new URL("../../deploy/Caddyfile", import.meta.url), "utf8");
const sent = [...caddyfile.matchAll(/Content-Security-Policy[ \t]+"([^"]*)"/g)].map(([, policy]) => policy);
// The place for Rybbit's origin, which is empty with analytics off and begins with a space when it is not.
const PLACE = "{rybbit_origin}";

it("the Caddyfile sends the site's content-security-policy, once, when analytics is off", () => {
  expect(sent.map((policy) => policy.replaceAll(PLACE, ""))).toEqual([SITE_CSP]);
});

it("the Caddyfile adds Rybbit's origin where scripts load from and send to, and nowhere else", () => {
  const origin = "https://rybbit.example.org";
  expect(sent.map((policy) => policy.replaceAll(PLACE, ` ${origin}`))).toEqual([allowing(SITE_CSP, origin)]);
  expect(allowing(SITE_CSP, origin).split("; ").filter((directive) => directive.includes(origin))).toEqual([
    `script-src 'self' ${origin}`,
    `connect-src 'self' ${origin}`,
  ]);
});

it("the policy allows nothing inline and nothing from elsewhere", () => {
  expect(SITE_CSP).not.toMatch(/unsafe|data:|https?:|\*/);
  expect(SITE_CSP).toContain("form-action 'none'");
});

it("the <meta> says what the header says, less frame-ancestors, which a <meta> ignores, and with any https script allowed", () => {
  const directives = (policy: string) => policy.split("; ");
  expect(directives(META_CSP)).toEqual(directives(allowing(SITE_CSP, "https:")).filter((directive) => directive !== "frame-ancestors 'none'"));
  expect(directives(META_CSP).filter((directive) => directive.includes("https:"))).toEqual(["script-src 'self' https:", "connect-src 'self' https:"]);
  expect(META_CSP).not.toContain("unsafe");
  expect(META_CSP).not.toContain("frame-ancestors");
  expect(directives(SITE_CSP)).toHaveLength(directives(META_CSP).length + 1);
});
