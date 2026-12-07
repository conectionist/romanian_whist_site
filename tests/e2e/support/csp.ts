import { expect, type Page } from "@playwright/test";

interface Violation {
  directive: string;
  disposition: string;
}

declare global {
  interface Window {
    __violations: Violation[];
    __inlineScriptRan?: boolean;
  }
}

/**
 * Adds an inline script, an inline style and a style attribute to the open page, as an injection would, and expects the page's
 * policy to refuse each: a violation is reported as enforced, the script does not run and the styles do not apply. A policy
 * that only reports, or that is not there, fails.
 */
export async function expectInlineCodeRefused(page: Page): Promise<void> {
  await page.evaluate(() => {
    window.__violations = [];
    document.addEventListener("securitypolicyviolation", (event) => window.__violations.push({ directive: event.effectiveDirective, disposition: event.disposition }));
  });
  // A page under a header and a <meta> that say the same is told of each refusal once for each of them.
  const violations = async () => {
    const all = await page.evaluate(() => window.__violations);
    return all.filter((violation, index) => all.findIndex((other) => other.directive === violation.directive && other.disposition === violation.disposition) === index);
  };

  const ran = await page.evaluate(() => {
    const script = document.createElement("script");
    script.textContent = "window.__inlineScriptRan = true";
    document.head.append(script);
    return window.__inlineScriptRan === true;
  });
  expect(ran, "an inline script ran").toBe(false);
  await expect.poll(violations).toEqual([{ directive: "script-src-elem", disposition: "enforce" }]);

  const styled = await page.evaluate(() => {
    const probe = document.createElement("div");
    probe.id = "inline-style-probe";
    document.body.append(probe);
    const style = document.createElement("style");
    style.textContent = "#inline-style-probe { margin-left: 13px }";
    document.head.append(style);
    return getComputedStyle(probe).marginLeft;
  });
  expect(styled, "an inline <style> applied").toBe("0px");
  await expect.poll(violations).toHaveLength(2);
  expect((await violations())[1]).toEqual({ directive: "style-src-elem", disposition: "enforce" });

  const attributed = await page.evaluate(() => {
    const probe = document.getElementById("inline-style-probe")!;
    probe.setAttribute("style", "margin-left: 17px");
    return getComputedStyle(probe).marginLeft;
  });
  expect(attributed, "a style attribute applied").toBe("0px");
  await expect.poll(violations).toHaveLength(3);
  expect((await violations())[2]).toEqual({ directive: "style-src-attr", disposition: "enforce" });
}
