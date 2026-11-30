export const SITE_CSP: string;
export function checkSite(baseUrl: string, options?: { dev?: boolean; timeoutMs?: number; log?: (line: string) => void }): Promise<number>;
