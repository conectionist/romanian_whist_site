import { afterEach, describe, expect, it } from "vitest";
import { formatDate, formatSize } from "../../src/i18n/format";

const zone = process.env.TZ;
afterEach(() => {
  if (zone === undefined) {
    delete process.env.TZ;
  } else {
    process.env.TZ = zone;
  }
});

describe("formatDate", () => {
  it.each([
    ["2026-12-01T11:56:14Z", "1 Dec 2026", "1 dec. 2026"],
    ["2026-11-24T11:21:49Z", "24 Nov 2026", "24 nov. 2026"],
    ["2026-09-05T08:00:00Z", "5 Sep 2026", "5 sept. 2026"],
    ["2027-01-31T00:00:00Z", "31 Jan 2027", "31 ian. 2027"],
  ])("%s is %s in English and %s in Romanian", (iso, en, ro) => {
    expect(formatDate(iso, "en")).toBe(en);
    expect(formatDate(iso, "ro")).toBe(ro);
  });

  it.each(["UTC", "Pacific/Auckland", "America/Los_Angeles", "Europe/Bucharest"])("stays the release's own day in %s, even at 23:30 UTC", (timeZone) => {
    process.env.TZ = timeZone;
    expect(formatDate("2026-12-01T23:30:00Z", "en")).toBe("1 Dec 2026");
    expect(formatDate("2026-12-01T23:30:00Z", "ro")).toBe("1 dec. 2026");
    expect(formatDate("2026-12-02T00:30:00Z", "en")).toBe("2 Dec 2026");
  });
});

describe("formatSize", () => {
  it.each([
    [30934012, "31 MB"],
    [44025190, "44 MB"],
    [42674680, "43 MB"],
    [612760, "613 KB"],
    [331776, "332 KB"],
    [449120, "449 KB"],
    [999400, "999 KB"],
    [999600, "1 MB"],
    [1_000_000, "1 MB"],
    [0, "0 KB"],
  ])("%d bytes is %s", (bytes, text) => {
    expect(formatSize(bytes, "en")).toBe(text);
    expect(formatSize(bytes, "ro")).toBe(text);
  });
});
