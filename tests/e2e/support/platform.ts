import type { Page } from "@playwright/test";

/** What a browser on each system says of itself: `navigator.userAgentData.platform`, where it has it, and the user agent. */
export const platforms = {
  windows: {
    platform: "Windows",
    userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Safari/537.36",
    maxTouchPoints: 0,
  },
  linux: {
    platform: "Linux",
    userAgent: "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Safari/537.36",
    maxTouchPoints: 0,
  },
  // Safari says nothing in userAgentData, and a Mac without a touch screen is a Mac.
  macos: {
    platform: null,
    userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.1 Safari/605.1.15",
    maxTouchPoints: 0,
  },
  // iPadOS says it is a Mac; only its touch screen tells them apart.
  ipad: {
    platform: null,
    userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.1 Safari/605.1.15",
    maxTouchPoints: 5,
  },
  // Android's user agent says Linux too.
  android: {
    platform: "Android",
    userAgent: "Mozilla/5.0 (Linux; Android 16; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Mobile Safari/537.36",
    maxTouchPoints: 5,
  },
  unknown: { platform: null, userAgent: "SomethingElse/1.0", maxTouchPoints: 0 },
} as const;

export type PlatformName = keyof typeof platforms;

/**
 * Makes the pages of a context see themselves on a system. The tests run on Linux, so a page
 * starts its downloads on Linux unless this says otherwise; the mock-up starts on Windows.
 */
export async function stubPlatform(target: Pick<Page, "addInitScript">, name: PlatformName): Promise<void> {
  await target.addInitScript((facts) => {
    Object.defineProperty(navigator, "userAgentData", { get: () => (facts.platform === null ? undefined : { platform: facts.platform }), configurable: true });
    Object.defineProperty(navigator, "userAgent", { get: () => facts.userAgent, configurable: true });
    Object.defineProperty(navigator, "maxTouchPoints", { get: () => facts.maxTouchPoints, configurable: true });
  }, platforms[name]);
}
