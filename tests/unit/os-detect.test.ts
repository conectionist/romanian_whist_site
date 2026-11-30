import { describe, expect, it } from "vitest";
import { detectOs, startingOs } from "../../src/scripts/os-detect";

const MAC = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.1 Safari/605.1.15";

describe("detectOs", () => {
  it.each([
    ["Windows", "windows"],
    ["Linux", "linux"],
    ["macOS", "macos"],
    ["Android", "android"],
    ["iOS", "ios"],
    ["Chrome OS", "chromeos"],
  ] as const)("userAgentData's %s is %s", (platform, os) => {
    expect(detectOs({ platform, userAgent: "" })).toBe(os);
  });

  it.each([
    ["Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Safari/537.36", "windows"],
    ["Mozilla/5.0 (X11; Linux x86_64; rv:145.0) Gecko/20100101 Firefox/145.0", "linux"],
    ["Mozilla/5.0 (X11; Ubuntu; Linux x86_64; rv:145.0) Gecko/20100101 Firefox/145.0", "linux"],
    [MAC, "macos"],
    ["Mozilla/5.0 (Linux; Android 16; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Mobile Safari/537.36", "android"],
    ["Mozilla/5.0 (iPhone; CPU iPhone OS 26_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.1 Mobile/15E148 Safari/604.1", "ios"],
    ["Mozilla/5.0 (iPad; CPU OS 12_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/12.1 Mobile/15E148 Safari/604.1", "ipados"],
    ["Mozilla/5.0 (X11; CrOS x86_64 14541.0.0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Safari/537.36", "chromeos"],
    ["SomethingElse/1.0", "other"],
    ["", "other"],
  ] as const)("%s is %s", (userAgent, os) => {
    expect(detectOs({ userAgent })).toBe(os);
  });

  it("a Mac user agent with a touch screen is an iPad", () => {
    expect(detectOs({ userAgent: MAC, maxTouchPoints: 5 })).toBe("ipados");
  });

  it("a Mac user agent with no touch screen is a Mac", () => {
    expect(detectOs({ userAgent: MAC, maxTouchPoints: 0 })).toBe("macos");
    expect(detectOs({ userAgent: MAC })).toBe("macos");
  });

  it("an unnamed platform falls back to the user agent", () => {
    expect(detectOs({ platform: "", userAgent: MAC })).toBe("macos");
    expect(detectOs({ platform: "Unknown", userAgent: "Mozilla/5.0 (X11; Linux x86_64)" })).toBe("linux");
  });

  it("Android is not Linux, though its user agent says so", () => {
    expect(detectOs({ platform: null, userAgent: "Mozilla/5.0 (Linux; Android 16) Mobile" })).toBe("android");
  });
});

describe("startingOs", () => {
  it("is Linux for Linux", () => {
    expect(startingOs("linux")).toBe("linux");
  });

  it.each(["windows", "macos", "android", "ios", "ipados", "chromeos", "other"] as const)("is Windows for %s", (os) => {
    expect(startingOs(os)).toBe("windows");
  });
});
