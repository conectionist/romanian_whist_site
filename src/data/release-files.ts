// Which file of a release is for which system. Like release-fetch.ts it has no runtime imports,
// so that the check of the built pages can use the same table as the build.
import type { Release } from "./release-fetch";

export type Client = "desktop" | "terminal";
export type System = "windows" | "linux" | "macos";
/** What the list of a system's files calls a file; the other formats have no name of their own. */
export type Format = "appimage" | "tarball" | "other";

export const clients: readonly Client[] = ["desktop", "terminal"];
export const systems: readonly System[] = ["windows", "linux", "macos"];

export interface ReleaseFile {
  name: string;
  url: string;
  size: number;
  /** The digest in hex, or null when GitHub reports none. */
  sha256: string | null;
  format: Format;
}

/**
 * Each system's files by the end of their names, in the order the page offers them: the first is
 * the button's, and a second is listed beside it.
 */
export const wanted: Record<Client, Record<System, { suffix: string; format: Format }[]>> = {
  desktop: {
    windows: [{ suffix: "-windows.zip", format: "other" }],
    linux: [
      { suffix: "-linux-x86_64.AppImage", format: "appimage" },
      { suffix: "-linux.tar.gz", format: "tarball" },
    ],
    macos: [{ suffix: "-macos.tar.gz", format: "other" }],
  },
  terminal: {
    windows: [{ suffix: "-windows.exe", format: "other" }],
    linux: [{ suffix: "-linux", format: "other" }],
    macos: [{ suffix: "-macos", format: "other" }],
  },
};

/** Where the files of a repository, written "owner/name", are: nothing else is a place the site sends visitors to. */
export function releasesPrefix(repository: string): string {
  return `https://github.com/${repository}/releases/`;
}

export function isKnownPlace(address: string, repository: string): boolean {
  try {
    return new URL(address).href.startsWith(releasesPrefix(repository));
  } catch {
    return false;
  }
}

export interface MappedFiles {
  files: Record<System, ReleaseFile[]>;
  /** The files that were wanted and not found, each as "system, suffix". */
  missing: string[];
  /** The files whose address is not under the repository's releases, each by name. */
  refused: string[];
}

export function mapFiles(client: Client, release: Release, repository: string): MappedFiles {
  const files: Record<System, ReleaseFile[]> = { windows: [], linux: [], macos: [] };
  const missing: string[] = [];
  const refused: string[] = [];
  for (const system of systems) {
    for (const { suffix, format } of wanted[client][system]) {
      const asset = release.assets.find((candidate) => candidate.name.endsWith(suffix));
      if (asset === undefined) {
        missing.push(`${system}, ${suffix}`);
      } else if (!isKnownPlace(asset.browser_download_url, repository)) {
        refused.push(asset.name);
        missing.push(`${system}, ${suffix}`);
      } else {
        const digest = /^sha256:([0-9a-f]{64})$/i.exec(asset.digest ?? "")?.[1];
        files[system].push({ name: asset.name, url: new URL(asset.browser_download_url).href, size: asset.size, sha256: digest?.toLowerCase() ?? null, format });
      }
    }
  }
  return { files, missing, refused };
}
