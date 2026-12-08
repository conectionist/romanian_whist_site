export type Os = "windows" | "linux" | "macos" | "android" | "ios" | "ipados" | "chromeos" | "other";

/** The download a switch starts on. Never macOS: its builds are experimental, and a Mac user picks them. */
export type StartingOs = "windows" | "linux";

export interface BrowserFacts {
  /** `navigator.userAgentData.platform`, where the browser has it. */
  platform?: string | null;
  userAgent: string;
  maxTouchPoints?: number;
}

function fromPlatform(platform: string): Os | null {
  switch (platform.toLowerCase()) {
    case "windows":
      return "windows";
    case "linux":
      return "linux";
    case "macos":
      return "macos";
    case "android":
      return "android";
    case "ios":
      return "ios";
    case "chrome os":
    case "chromium os":
      return "chromeos";
    default:
      return null;
  }
}

export function detectOs({ platform, userAgent, maxTouchPoints = 0 }: BrowserFacts): Os {
  const named = platform ? fromPlatform(platform) : null;
  if (named !== null) {
    return named;
  }
  // Android's user agent says Linux too, so it is asked first.
  if (/android/i.test(userAgent)) {
    return "android";
  }
  if (/iphone|ipod/i.test(userAgent)) {
    return "ios";
  }
  if (/ipad/i.test(userAgent)) {
    return "ipados";
  }
  if (/macintosh|mac os x/i.test(userAgent)) {
    // iPadOS says it is a Mac; only a touch screen tells them apart.
    return maxTouchPoints > 1 ? "ipados" : "macos";
  }
  if (/windows/i.test(userAgent)) {
    return "windows";
  }
  if (/cros/i.test(userAgent)) {
    return "chromeos";
  }
  if (/linux|x11/i.test(userAgent)) {
    return "linux";
  }
  return "other";
}

export function startingOs(os: Os): StartingOs {
  return os === "linux" ? "linux" : "windows";
}
