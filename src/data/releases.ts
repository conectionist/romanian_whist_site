// The latest release of each client, read from GitHub when the site is built, and the file of each
// system in it. When GitHub can't be asked, the committed answer of the last good time is used.
import { appendFile } from "node:fs/promises";
import { links } from "./links";
import { fetchLatestRelease, trimRelease, type Release } from "./release-fetch";
import { clients, mapFiles, systems, wanted, type Client, type ReleaseFile, type System } from "./release-files";
import fallbackFile from "./releases.fallback.json";

export type { Client, Format, ReleaseFile, System } from "./release-files";

export type Source = "live" | "fallback";

export interface ClientRelease {
  /** The release's tag, such as "v2.3.0". */
  tag: string;
  /** When it was published, as GitHub writes it: an ISO time in UTC. */
  publishedAt: string;
  /** Each system's files, the button's first. A system with none has an empty list. */
  files: Record<System, ReleaseFile[]>;
  /** The page of all the client's releases: where a system with no file sends the visitor. */
  releasesUrl: string;
  source: Source;
}

export type Releases = Record<Client, ClientRelease>;

export interface Environment {
  GITHUB_TOKEN?: string;
  RELEASES_API_URL?: string;
  RELEASES_STRICT?: string;
  GITHUB_STEP_SUMMARY?: string;
  /** The folder the build writes, which names the build in the summary. */
  OUT_DIR?: string;
}

/** What the loading reads and writes, so that a test can give it all of it. */
export interface Dependencies {
  fetch?: typeof fetch;
  env?: Environment;
  fallback?: unknown;
  timeoutMs?: number;
  log?: (line: string) => void;
  warn?: (line: string) => void;
  /** Where the CI job's summary goes; by default the file GITHUB_STEP_SUMMARY names, and nowhere from the dev server. */
  summarize?: (markdown: string) => Promise<void>;
}

const repositoryOf = (client: Client) => new URL(links.repos[client]).pathname.slice(1);

function describe(error: unknown): string {
  if (!(error instanceof Error)) {
    return String(error);
  }
  if (error.name === "TimeoutError") {
    return "GitHub did not answer in time";
  }
  const cause = error.cause as { code?: string; message?: string } | undefined;
  const detail = cause?.code ?? cause?.message;
  return detail ? `${error.message} (${detail})` : error.message;
}

export async function loadReleases(dependencies: Dependencies = {}): Promise<Releases> {
  const env = dependencies.env ?? (process.env as Environment);
  const fallback = (dependencies.fallback ?? fallbackFile) as Partial<Record<Client, unknown>>;
  const log = dependencies.log ?? ((line: string) => console.log(line));
  const warn = dependencies.warn ?? ((line: string) => console.warn(line));
  const strict = env.RELEASES_STRICT === "1" || env.RELEASES_STRICT === "true";
  const problems: string[] = [];
  const rows: string[] = [];

  const releases = {} as Releases;
  await Promise.all(
    clients.map(async (client) => {
      const repository = repositoryOf(client);
      let release: Release;
      let source: Source;
      try {
        release = await fetchLatestRelease(repository, {
          api: env.RELEASES_API_URL || undefined,
          token: env.GITHUB_TOKEN,
          fetch: dependencies.fetch,
          timeoutMs: dependencies.timeoutMs,
        });
        source = "live";
      } catch (error) {
        try {
          release = trimRelease(fallback[client]);
        } catch (broken) {
          throw new Error(`The latest ${client} release could not be read (${describe(error)}), and releases.fallback.json has no good one: ${describe(broken)}`);
        }
        source = "fallback";
        problems.push(`${client}: GitHub was not asked successfully (${describe(error)}), so releases.fallback.json is used`);
      }

      const { files, missing, refused } = mapFiles(client, release, repository);
      const count = systems.reduce((sum, system) => sum + files[system].length, 0);
      const expected = systems.reduce((sum, system) => sum + wanted[client][system].length, 0);
      for (const name of refused) {
        problems.push(`${client}: ${name} is not under ${links.releases[client]}/ and is left out`);
      }
      for (const place of missing) {
        problems.push(`${client}: no file for ${place}`);
      }
      releases[client] = { tag: release.tag_name, publishedAt: release.published_at, files, releasesUrl: links.releases[client], source };

      const day = release.published_at.slice(0, 10);
      const where = source === "live" ? "GitHub" : "releases.fallback.json";
      (source === "live" && missing.length === 0 ? log : warn)(`[releases] ${client} ${release.tag_name} (${day}) from ${where}: ${count} of ${expected} files`);
      rows.push(`| ${client} | ${release.tag_name} | ${day} | ${where} | ${count} of ${expected} |`);
    }),
  );

  for (const problem of problems) {
    warn(`[releases] ${problem}`);
  }
  // A job builds the site more than once (the build, then the one made with GitHub out of reach), and each table says which.
  const summary = [
    `### Release data for \`${env.OUT_DIR || "dist"}\``,
    "",
    "| Client | Release | Published | Read from | Files |",
    "|---|---|---|---|---|",
    ...clients.map((client) => rows.find((row) => row.startsWith(`| ${client} |`)) ?? ""),
    "",
    ...problems.map((problem) => `- ${problem}`),
    "",
  ].join("\n");
  const summarize =
    dependencies.summarize ??
    (async (markdown: string) => {
      // The dev server loads the data again whenever the file is saved, and would fill the summary with tables of no build.
      if (env.GITHUB_STEP_SUMMARY && !import.meta.env.DEV) {
        await appendFile(env.GITHUB_STEP_SUMMARY, markdown);
      }
    });
  await summarize(summary);

  if (strict && problems.length > 0) {
    throw new Error(`RELEASES_STRICT is set and the release data is not whole:\n${problems.map((problem) => `  ${problem}`).join("\n")}`);
  }
  return releases;
}

let loading: Promise<Releases> | undefined;

/** The release data, asked for once however many pages need it. */
export function getReleases(): Promise<Releases> {
  loading ??= loadReleases();
  return loading;
}
