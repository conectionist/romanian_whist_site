import type { Release } from "../src/data/release-fetch";

export interface PageFacts {
  downloads: { href: string; file: string; size: string; sha256: string | null }[];
  sources: (string | undefined)[];
  times: string[];
  badges: string[];
}

export function pageFacts(html: string): PageFacts;
export function headOf(url: string): Promise<{ status: number; size: number | null }>;
export function releaseFiles(releases: Record<"desktop" | "terminal", Release>): string;
export function problemsOf(input: {
  pages: { name: string; html: string }[];
  releases: Record<"desktop" | "terminal", Release>;
  head: (url: string) => Promise<{ status: number; size: number | null }>;
}): Promise<{ problems: string[]; unchecked: string[] }>;
export function exitCodeOf(result: { problems: string[]; unchecked: string[] }): 0 | 2 | 20;
