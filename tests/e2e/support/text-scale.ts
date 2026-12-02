import type { BrowserContext, Page } from "@playwright/test";

/**
 * A visitor who enlarges the text, with a phone's font size or the browser's text zoom, is what makes About's table of
 * computer players scroll in its box, now that it fits a phone. Chromium has no text scale to switch on in a test, so the
 * table's own text is set to `scale` times its size by a style.
 */
const rules = (scale: number) => `[data-scroll-x] table { font-size: ${16 * scale}px !important } [data-scroll-x] thead th { font-size: ${13 * scale}px !important }`;

/** Adds the style to a page that runs scripts, in a context that accepts it with bypassCSP. */
export async function enlargePlayersText(page: Page, scale: number): Promise<void> {
  await page.addStyleTag({ content: rules(scale) });
}

/** Adds the style to every stylesheet the context loads, before the page is opened, for a page that runs no script. */
export async function enlargePlayersTextBeforeLoad(context: BrowserContext, scale: number): Promise<void> {
  await context.route(/\.css(\?.*)?$/, async (route) => {
    const response = await route.fetch();
    await route.fulfill({ response, body: `${await response.text()}\n${rules(scale)}` });
  });
}
