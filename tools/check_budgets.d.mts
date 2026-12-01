export const PAGE_BUDGET: number;
export const CLIP_BUDGET: number;

export interface PageWeight {
  name: string;
  /** The gzipped HTML, stylesheets and scripts together. */
  bytes: number;
  html: number;
  css: number;
  js: number;
}

export function checkBudgets(
  dir: string,
  base: string,
  limits?: { pageBudget?: number; clipBudget?: number },
): { problems: string[]; pages: PageWeight[]; clips: { name: string; bytes: number }[] };
