// Asks GitHub for a repository's latest release and keeps what the site uses. It imports nothing,
// and reads no import.meta.env, so that Node can run it as well as the build.

export interface ReleaseAsset {
  name: string;
  size: number;
  browser_download_url: string;
  /** GitHub's "sha256:<hex>", or null when it reports none. */
  digest: string | null;
}

export interface Release {
  tag_name: string;
  published_at: string;
  html_url: string;
  assets: ReleaseAsset[];
}

export const DEFAULT_API = "https://api.github.com";
export const TIMEOUT_MS = 10_000;

export interface FetchOptions {
  /** The API's address; `RELEASES_API_URL` names another, for a build with GitHub out of reach. */
  api?: string;
  /** Sent only when it holds something: an empty secret is the same as none. */
  token?: string;
  timeoutMs?: number;
  fetch?: typeof fetch;
}

/** The answer's shape was not the one the site relies on. */
export class ReleaseShapeError extends Error {}

function text(value: unknown, what: string): string {
  if (typeof value !== "string" || value.trim() === "") {
    throw new ReleaseShapeError(`${what} is not a text`);
  }
  return value;
}

/** What the site keeps of a release, checked: an answer from GitHub, or the committed fallback. */
export function trimRelease(answer: unknown): Release {
  if (typeof answer !== "object" || answer === null) {
    throw new ReleaseShapeError("the release is not an object");
  }
  const release = answer as Record<string, unknown>;
  const published = text(release.published_at, "published_at");
  if (Number.isNaN(Date.parse(published))) {
    throw new ReleaseShapeError(`published_at ${JSON.stringify(published)} is not a date`);
  }
  if (!Array.isArray(release.assets)) {
    throw new ReleaseShapeError("assets is not a list");
  }
  const assets = release.assets.map((entry: unknown, index): ReleaseAsset => {
    if (typeof entry !== "object" || entry === null) {
      throw new ReleaseShapeError(`asset ${index} is not an object`);
    }
    const asset = entry as Record<string, unknown>;
    const size = asset.size;
    if (typeof size !== "number" || !Number.isFinite(size) || size < 0) {
      throw new ReleaseShapeError(`asset ${index} has no size`);
    }
    const digest = asset.digest ?? null;
    if (digest !== null && typeof digest !== "string") {
      throw new ReleaseShapeError(`asset ${index} has a digest that is not a text`);
    }
    return {
      name: text(asset.name, `asset ${index}'s name`),
      size,
      browser_download_url: text(asset.browser_download_url, `asset ${index}'s browser_download_url`),
      digest,
    };
  });
  return { tag_name: text(release.tag_name, "tag_name"), published_at: published, html_url: text(release.html_url, "html_url"), assets };
}

/** The latest release of `repository`, written "owner/name". Throws when GitHub can't be asked or answers badly. */
export async function fetchLatestRelease(repository: string, options: FetchOptions = {}): Promise<Release> {
  const { api = DEFAULT_API, token = "", timeoutMs = TIMEOUT_MS, fetch: ask = fetch } = options;
  const address = `${api.replace(/\/+$/, "")}/repos/${repository}/releases/latest`;
  // One limit of time for the whole of it, the second request included.
  const signal = AbortSignal.timeout(timeoutMs);
  const request = (bearer: string) => {
    const headers: Record<string, string> = { Accept: "application/vnd.github+json" };
    if (bearer !== "") {
      headers.Authorization = `Bearer ${bearer}`;
    }
    return ask(address, { headers, signal });
  };

  let response = await request(token.trim());
  // A token that has gone stale is refused with 401 even for what needs no token: asked once more without it, it cannot cost the live data.
  if (response.status === 401 && token.trim() !== "") {
    response = await request("");
  }
  if (!response.ok) {
    throw new Error(`${address} answered ${response.status}`);
  }
  let answer: unknown;
  try {
    answer = await response.json();
  } catch {
    throw new ReleaseShapeError(`${address} did not answer with JSON`);
  }
  return trimRelease(answer);
}
