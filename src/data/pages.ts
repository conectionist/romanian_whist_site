// The four pages, by the Romanian address of each; English has the same ones under /en.
export const pagePaths = {
  home: "/",
  downloads: "/downloads/",
  screenshots: "/screenshots/",
  about: "/about/",
} as const;

export type PageId = keyof typeof pagePaths;
