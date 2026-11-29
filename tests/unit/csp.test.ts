import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { SITE_CSP } from "../../tools/smoke.mjs";

it("the Caddyfile sends the site's content-security-policy, once", () => {
  const caddyfile = readFileSync(new URL("../../deploy/Caddyfile", import.meta.url), "utf8");
  const sent = [...caddyfile.matchAll(/Content-Security-Policy[ \t]+"([^"]*)"/g)].map(([, policy]) => policy);
  expect(sent).toEqual([SITE_CSP]);
});

it("the policy allows nothing inline and nothing from elsewhere", () => {
  expect(SITE_CSP).not.toMatch(/unsafe|data:|https?:|\*/);
  expect(SITE_CSP).toContain("form-action 'none'");
});
