import { WIDE } from "./support/mockup";
import { everyPage, expect, test } from "./support/site";

// The pictures a page loads before any scroll at 1440 x 900: the first screen's, and every lazy one the
// browser decides is near enough. So they are counted in a browser, as the bytes each answer carried.

const IMAGE_BUDGET = 400_000;

for (const { url } of everyPage) {
  test(`${url} loads under 400 KB of pictures before a scroll, and no video`, async ({ page }, testInfo) => {
    await page.setViewportSize(WIDE);
    const pictures = new Map<string, { bytes: number; length: number | null }>();
    const videos: string[] = [];
    page.on("requestfinished", async (request) => {
      const response = await request.response();
      if (response === null) {
        return;
      }
      if (request.resourceType() === "media" || /\.(webm|mp4)(\?|$)/.test(request.url())) {
        videos.push(request.url());
      }
      if (request.resourceType() === "image") {
        const length = Number(response.headers()["content-length"]);
        pictures.set(request.url(), { bytes: (await request.sizes()).responseBodySize, length: Number.isFinite(length) ? length : null });
      }
    });

    await page.goto(url);
    await page.evaluate(() => document.fonts.ready);
    await page.waitForLoadState("networkidle");
    // The last answers' sizes arrive a moment after the answers do.
    await page.waitForTimeout(300);
    expect(pictures.size).toBeGreaterThan(0);

    const total = [...pictures.values()].reduce((sum, picture) => sum + picture.bytes, 0);
    testInfo.annotations.push({ type: "pictures", description: `${pictures.size} pictures, ${total} bytes` });
    console.log(`${url}: ${pictures.size} pictures, ${total} bytes`);
    expect(total).toBeLessThanOrEqual(IMAGE_BUDGET);
    expect(videos, "no video is fetched before a clip plays").toEqual([]);

    // What the browser says it received is what the server says it sent.
    for (const [address, picture] of pictures) {
      if (picture.length !== null) {
        expect(picture.bytes, address).toBe(picture.length);
      }
    }
  });
}

test("a picture's received size is the file's size, so the total above is not a guess", async ({ page, request }) => {
  await page.setViewportSize(WIDE);
  let counted: { url: string; bytes: number } | null = null;
  page.on("requestfinished", async (done) => {
    if (done.resourceType() === "image" && counted === null && done.url().includes("/_astro/")) {
      counted = { url: done.url(), bytes: (await done.sizes()).responseBodySize };
    }
  });
  await page.goto("/en/screenshots/");
  await page.waitForLoadState("networkidle");
  await expect.poll(() => counted).not.toBeNull();
  const { url, bytes } = counted as unknown as { url: string; bytes: number };
  const answer = await request.get(url);
  expect(bytes).toBe((await answer.body()).length);
});
