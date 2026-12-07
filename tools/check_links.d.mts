export interface Tag {
  name: string;
  attributes: Map<string, string>;
}

export const KNOWN_MISSING_ANCHORS: string[];
export function tags(html: string): Tag[];
export function inlineCode(pageTags: Tag[]): string[];
export function headProblems(pageTags: Tag[]): string[];
export function checkSite(dir: string, base: string): { problems: string[]; known: string[]; pages: number };
export function newTabProblems(html: string, lang: string, origin: string | null): string[];
