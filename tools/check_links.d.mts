export interface Tag {
  name: string;
  attributes: Map<string, string>;
}

export const KNOWN_MISSING_ANCHORS: string[];
export function tags(html: string): Tag[];
export function inlineCode(pageTags: Tag[]): string[];
export function headProblems(pageTags: Tag[], page: { is404: boolean; lang: string | undefined; base: string; exists: (address: string) => boolean }): string[];
export function structuredDataProblems(html: string): string[];
export function robotsProblems(text: string, base: string, exists: (address: string) => boolean): string[];
export function checkSite(dir: string, base: string): { problems: string[]; known: string[]; pages: number };
export function newTabProblems(html: string, lang: string, origin: string | null): string[];
export function referrerProblems(html: string): string[];
