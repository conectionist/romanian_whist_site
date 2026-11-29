import type { Page } from "@playwright/test";
import type { Lang, PageId } from "./site";

export const WIDE = { width: 1440, height: 900 } as const;
export const PHONE = { width: 390, height: 844 } as const;

/** The height of each page in the mock-up's pictures, in CSS pixels: wide, and on a phone. */
export const mockupHeights: Record<Lang, Record<PageId, { wide: number; phone: number }>> = {
  en: {
    home: { wide: 2863, phone: 4442 },
    downloads: { wide: 2294, phone: 3974 },
    screenshots: { wide: 3679, phone: 8402 },
    about: { wide: 2949, phone: 5174 },
  },
  ro: {
    home: { wide: 2829, phone: 4350 },
    downloads: { wide: 2246, phone: 3969 },
    screenshots: { wide: 3679, phone: 8404 },
    about: { wide: 2924, phone: 4925 },
  },
};

/**
 * Makes the page as tall as the mock-up's. The felt's glow grows with the page, so the felt behind
 * a title is the finished page's only at the finished page's height.
 */
export async function setPageHeight(page: Page, height: number): Promise<void> {
  await page.addStyleTag({ content: `body { min-height: ${height}px !important; }` });
}
