import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, afterEach, describe, expect, it, vi } from "vitest";
import { fetchLatestRelease, trimRelease } from "../../src/data/release-fetch";
import { mapFiles, systems } from "../../src/data/release-files";
import { getReleases, loadReleases, type Client, type Dependencies, type Releases } from "../../src/data/releases";
import fallback from "../../src/data/releases.fallback.json";

type Answer = { assets: Record<string, unknown>[] } & Record<string, unknown>;

const recorded = (client: Client): Answer => JSON.parse(readFileSync(new URL(`./fixtures/${client}-latest.json`, import.meta.url), "utf8"));
const repositories = { desktop: "romanian_whist_desktop", terminal: "romanian_whist_terminal" } as const;
type Answerer = (init: RequestInit) => Response | Promise<Response>;

/** A GitHub that answers each client's request with its recorded answer, or with what a test says. */
function github(answers: Partial<Record<Client, Answerer>> = {}) {
  const calls: { url: string; headers: Record<string, string> }[] = [];
  const ask = (async (input: string | URL | Request, init: RequestInit = {}) => {
    const url = String(input);
    calls.push({ url, headers: { ...(init.headers as Record<string, string>) } });
    const client: Client = url.includes("romanian_whist_desktop") ? "desktop" : "terminal";
    return answers[client] ? answers[client](init) : Response.json(recorded(client));
  }) as typeof fetch;
  return { fetch: ask, calls };
}

/** Everything the loading writes, kept, with no network and no file. */
function run(more: Dependencies = {}) {
  const out = { log: [] as string[], warn: [] as string[], summary: [] as string[] };
  const result = loadReleases({
    env: {},
    log: (line) => out.log.push(line),
    warn: (line) => out.warn.push(line),
    summarize: async (markdown) => {
      out.summary.push(markdown);
    },
    ...more,
  });
  return { result, out };
}

const names = (releases: Releases, client: Client) => systems.flatMap((system) => releases[client].files[system].map((file) => file.name));
/** The recorded answer of a client without the assets whose name ends with one of these. */
const without = (client: Client, ...suffixes: string[]): Answer => {
  const answer = recorded(client);
  return { ...answer, assets: answer.assets.filter((asset) => !suffixes.some((suffix) => String(asset.name).endsWith(suffix))) };
};

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("the recorded answers", () => {
  it("map to seven files with their names, sizes and digests", async () => {
    const { result } = run({ fetch: github().fetch });
    const releases = await result;
    expect(releases.desktop.tag).toBe("v2.3.0");
    expect(releases.desktop.publishedAt).toBe("2026-12-01T11:56:14Z");
    expect(releases.terminal.tag).toBe("v2.5.7");
    expect(releases.terminal.publishedAt).toBe("2026-11-24T11:21:49Z");
    expect(releases.desktop.source).toBe("live");
    expect(releases.terminal.source).toBe("live");

    expect(names(releases, "desktop")).toEqual([
      "romanian_whist_desktop-2.3.0-windows.zip",
      "romanian_whist_desktop-2.3.0-linux-x86_64.AppImage",
      "romanian_whist_desktop-2.3.0-linux.tar.gz",
      "romanian_whist_desktop-2.3.0-macos.tar.gz",
    ]);
    expect(names(releases, "terminal")).toEqual([
      "terminal_romanian_whist-2.5.7-windows.exe",
      "terminal_romanian_whist-2.5.7-linux",
      "terminal_romanian_whist-2.5.7-macos",
    ]);
    const [appImage, tarball] = releases.desktop.files.linux;
    expect(appImage).toMatchObject({ format: "appimage", size: 42674680, sha256: "073a51900e7880bdc09a99bcdc91a5c7d786e3b5941f410d44af499cd554f071" });
    expect(appImage.url).toBe("https://github.com/conectionist/romanian_whist_desktop/releases/download/v2.3.0/romanian_whist_desktop-2.3.0-linux-x86_64.AppImage");
    expect(tarball).toMatchObject({ format: "tarball", size: 44025190, sha256: "d669cb3f77b5b8f78c65fd689d396cd7bb3d8932ee2cdd7cd9a3da52e01819c9" });
    expect(releases.terminal.files.windows[0]).toMatchObject({ size: 331776, sha256: "c4292821ab79f1a1d2efd6bd638555558062f94f722ba209504331a97e98546f" });
    expect(releases.desktop.releasesUrl).toBe("https://github.com/conectionist/romanian_whist_desktop/releases");
  });

  it("are asked for at the API's address, with no header for a token that is empty or missing", async () => {
    for (const env of [{}, { GITHUB_TOKEN: "" }, { GITHUB_TOKEN: "  " }]) {
      const { fetch: ask, calls } = github();
      await run({ fetch: ask, env }).result;
      expect(calls.map((call) => call.url).sort()).toEqual([
        `https://api.github.com/repos/conectionist/${repositories.desktop}/releases/latest`,
        `https://api.github.com/repos/conectionist/${repositories.terminal}/releases/latest`,
      ]);
      for (const call of calls) {
        expect(call.headers.Accept).toBe("application/vnd.github+json");
        expect(call.headers).not.toHaveProperty("Authorization");
      }
    }
  });

  it("are asked with the token when there is one, and at the address RELEASES_API_URL names", async () => {
    const { fetch: ask, calls } = github();
    await run({ fetch: ask, env: { GITHUB_TOKEN: "secret", RELEASES_API_URL: "http://127.0.0.1:9/" } }).result;
    expect(calls).toHaveLength(2);
    for (const call of calls) {
      expect(call.headers.Authorization).toBe("Bearer secret");
      expect(call.url.startsWith("http://127.0.0.1:9/repos/conectionist/")).toBe(true);
    }
  });

  it("are named in the log and the summary, whose heading names the build", async () => {
    const { result, out } = run({ fetch: github().fetch });
    await result;
    expect(out.summary[0]).toMatch(/^### Release data for `dist`\n/);
    expect(out.log.join("\n")).toContain("desktop v2.3.0 (2026-12-01) from GitHub: 4 of 4 files");
    expect(out.log.join("\n")).toContain("terminal v2.5.7 (2026-11-24) from GitHub: 3 of 3 files");
    expect(out.warn).toEqual([]);
    expect(out.summary.join("\n")).toMatch(/\| desktop \| v2\.3\.0 \| 2026-12-01 \| GitHub \| 4 of 4 \|/);
    expect(out.summary.join("\n")).toMatch(/\| terminal \| v2\.5\.7 \| 2026-11-24 \| GitHub \| 3 of 3 \|/);
  });
});

describe("the summary", () => {
  it.each([
    [undefined, "dist"],
    ["", "dist"],
    ["build/offline-dist", "build/offline-dist"],
  ])("with OUT_DIR %j is of the build in %s", async (OUT_DIR, folder) => {
    const { result, out } = run({ fetch: github().fetch, env: { OUT_DIR } });
    await result;
    expect(out.summary).toHaveLength(1);
    expect(out.summary[0].split("\n")[0]).toBe(`### Release data for \`${folder}\``);
  });

  describe("written to the file GITHUB_STEP_SUMMARY names", () => {
    const folder = mkdtempSync(join(tmpdir(), "releases-summary-"));
    afterAll(() => rmSync(folder, { recursive: true, force: true }));
    const load = (file: string, OUT_DIR: string) => loadReleases({ fetch: github().fetch, env: { GITHUB_STEP_SUMMARY: file, OUT_DIR }, log: () => undefined, warn: () => undefined });

    it("by a build, one table for each build that loads it", async () => {
      vi.stubEnv("DEV", false);
      const file = join(folder, "build.md");
      await load(file, "dist");
      await load(file, "build/offline-dist");
      const written = readFileSync(file, "utf8");
      expect(written.match(/^### Release data for /gm)).toHaveLength(2);
      expect(written).toContain("### Release data for `dist`");
      expect(written).toContain("### Release data for `build/offline-dist`");
    });

    it("by no dev server", async () => {
      vi.stubEnv("DEV", true);
      const file = join(folder, "dev.md");
      await load(file, "dist");
      expect(existsSync(file)).toBe(false);
    });
  });
});

describe("a file that is not there or not right", () => {
  it("leaves its system with no file, and the others whole", async () => {
    const { result, out } = run({ fetch: github({ desktop: () => Response.json(without("desktop", "-windows.zip")) }).fetch });
    const releases = await result;
    expect(releases.desktop.files.windows).toEqual([]);
    expect(releases.desktop.files.linux).toHaveLength(2);
    expect(releases.desktop.files.macos).toHaveLength(1);
    expect(releases.desktop.source).toBe("live");
    expect(out.warn.join("\n")).toContain("desktop: no file for windows, -windows.zip");
  });

  it("with no AppImage leaves the tarball as the only Linux file", async () => {
    const releases = await run({ fetch: github({ desktop: () => Response.json(without("desktop", ".AppImage")) }).fetch }).result;
    expect(releases.desktop.files.linux.map((file) => file.format)).toEqual(["tarball"]);
  });

  it("with no digest keeps the file and no SHA-256", async () => {
    const answer = recorded("terminal");
    answer.assets[0].digest = null;
    delete answer.assets[1].digest;
    answer.assets[2].digest = "md5:abc";
    const releases = await run({ fetch: github({ terminal: () => Response.json(answer) }).fetch }).result;
    expect(systems.flatMap((system) => releases.terminal.files[system].map((file) => file.sha256))).toEqual([null, null, null]);
  });

  it.each([
    ["another site", "https://example.org/romanian_whist_desktop-2.3.0-windows.zip"],
    ["another repository", "https://github.com/conectionist/other/releases/download/v1/romanian_whist_desktop-2.3.0-windows.zip"],
    ["another owner", "https://github.com/someone/romanian_whist_desktop/releases/download/v1/romanian_whist_desktop-2.3.0-windows.zip"],
    ["a path that climbs out", "https://github.com/conectionist/romanian_whist_desktop/releases/../archive/x-windows.zip"],
    ["plain http", "http://github.com/conectionist/romanian_whist_desktop/releases/download/v1/x-windows.zip"],
    ["a name before the address", "https://github.com@example.org/conectionist/romanian_whist_desktop/releases/x-windows.zip"],
    ["nothing a browser can read", "not an address"],
  ])("with %s as its address is refused", async (_what, address) => {
    const answer = recorded("desktop");
    answer.assets.find((asset) => String(asset.name).endsWith("-windows.zip"))!.browser_download_url = address;
    const { result, out } = run({ fetch: github({ desktop: () => Response.json(answer) }).fetch });
    const releases = await result;
    expect(releases.desktop.files.windows).toEqual([]);
    expect(releases.desktop.files.linux).toHaveLength(2);
    expect(out.warn.join("\n")).toContain("is not under https://github.com/conectionist/romanian_whist_desktop/releases/");
  });

  it("stops a strict build, whether it is missing, refused or a fallback", async () => {
    await expect(run({ fetch: github({ desktop: () => Response.json(without("desktop", ".AppImage")) }).fetch, env: { RELEASES_STRICT: "1" } }).result).rejects.toThrow(/RELEASES_STRICT[^]*no file for linux, -linux-x86_64\.AppImage/);
    const refused = recorded("terminal");
    refused.assets[0].browser_download_url = "https://example.org/x";
    await expect(run({ fetch: github({ terminal: () => Response.json(refused) }).fetch, env: { RELEASES_STRICT: "1" } }).result).rejects.toThrow(/RELEASES_STRICT/);
    await expect(run({ fetch: github({ desktop: () => new Response("", { status: 500 }) }).fetch, env: { RELEASES_STRICT: "true" } }).result).rejects.toThrow(/releases\.fallback\.json is used/);
  });

  it("passes a strict build when nothing is wrong, and an empty RELEASES_STRICT is not strict", async () => {
    await expect(run({ fetch: github().fetch, env: { RELEASES_STRICT: "1" } }).result).resolves.toBeDefined();
    await expect(run({ fetch: github({ desktop: () => new Response("", { status: 500 }) }).fetch, env: { RELEASES_STRICT: "" } }).result).resolves.toBeDefined();
  });
});

describe("GitHub failing", () => {
  const failures: [string, Answerer, RegExp][] = [
    ["a refused request", () => Response.json({ message: "API rate limit exceeded" }, { status: 403 }), /answered 403/],
    ["a server error", () => new Response("", { status: 502 }), /answered 502/],
    [
      "a network that fails",
      () => {
        throw Object.assign(new TypeError("fetch failed"), { cause: { code: "ECONNREFUSED" } });
      },
      /ECONNREFUSED/,
    ],
    ["an answer that is not JSON", () => new Response("<html>", { status: 200 }), /not answer with JSON/],
    ["an answer without assets", () => Response.json({ tag_name: "v9", published_at: "2026-12-01T00:00:00Z", html_url: "https://github.com/x" }), /assets is not a list/],
    ["an answer with no tag", () => Response.json({ ...recorded("desktop"), tag_name: "" }), /tag_name/],
    [
      "an answer that is too slow",
      (init) => new Promise<Response>((_resolve, reject) => init.signal?.addEventListener("abort", () => reject(init.signal?.reason))),
      /did not answer in time/,
    ],
  ];

  it.each(failures)("%s uses that client's fallback, and only that client's", async (_what, answer, why) => {
    const { result, out } = run({ fetch: github({ desktop: answer }).fetch, timeoutMs: 30 });
    const releases = await result;
    expect(releases.desktop.source).toBe("fallback");
    expect(releases.desktop.tag).toBe(fallback.desktop.tag_name);
    expect(names(releases, "desktop")).toHaveLength(4);
    expect(releases.terminal.source).toBe("live");
    expect(out.warn.join("\n")).toMatch(why);
    // The committed file's own release, which a refresh of it changes.
    const day = fallback.desktop.published_at.slice(0, 10);
    expect(out.warn.join("\n")).toContain(`desktop ${fallback.desktop.tag_name} (${day}) from releases.fallback.json: 4 of 4 files`);
    expect(out.summary.join("\n")).toContain(`| desktop | ${fallback.desktop.tag_name} | ${day} | releases.fallback.json | 4 of 4 |`);
    expect(out.summary.join("\n")).toMatch(/\| terminal \| v2\.5\.7 \| 2026-11-24 \| GitHub \| 3 of 3 \|/);
  });

  it("uses both fallbacks when GitHub can't be reached at all", async () => {
    const refuse = () => {
      throw new TypeError("fetch failed");
    };
    const releases = await run({ fetch: github({ desktop: refuse, terminal: refuse }).fetch }).result;
    expect([releases.desktop.source, releases.terminal.source]).toEqual(["fallback", "fallback"]);
    expect(names(releases, "desktop")).toHaveLength(4);
    expect(names(releases, "terminal")).toHaveLength(3);
  });

  it("fails the build when the fallback is no good either", async () => {
    const refuse = () => new Response("", { status: 500 });
    await expect(run({ fetch: github({ desktop: refuse }).fetch, fallback: { terminal: fallback.terminal } }).result).rejects.toThrow(/releases\.fallback\.json has no good one/);
  });
});

describe("the committed fallback", () => {
  it.each([
    ["desktop", 4],
    ["terminal", 3],
  ] as const)("holds every file of the %s client, with a digest and an address of the repository", (client, count) => {
    const release = trimRelease(fallback[client]);
    const { files, missing, refused } = mapFiles(client, release, `conectionist/${repositories[client]}`);
    expect(missing).toEqual([]);
    expect(refused).toEqual([]);
    const all = systems.flatMap((system) => files[system]);
    expect(all).toHaveLength(count);
    for (const file of all) {
      expect(file.sha256, file.name).toMatch(/^[0-9a-f]{64}$/);
      expect(file.size, file.name).toBeGreaterThan(100_000);
    }
  });

  it("is the same shape as GitHub's answer, trimmed", () => {
    expect(Object.keys(fallback)).toEqual(["desktop", "terminal"]);
    for (const release of Object.values(fallback)) {
      expect(Object.keys(release).sort()).toEqual(["assets", "html_url", "published_at", "tag_name"]);
      expect(trimRelease(release)).toEqual(release);
    }
  });
});

describe("trimRelease", () => {
  it("keeps only what the site uses", () => {
    const trimmed = trimRelease(recorded("terminal"));
    expect(Object.keys(trimmed).sort()).toEqual(["assets", "html_url", "published_at", "tag_name"]);
    expect(Object.keys(trimmed.assets[0]).sort()).toEqual(["browser_download_url", "digest", "name", "size"]);
  });

  it.each([
    ["null", null],
    ["a date that is none", { ...recorded("terminal"), published_at: "yesterday" }],
    ["an asset with no size", { ...recorded("terminal"), assets: [{ name: "x", browser_download_url: "https://github.com/x" }] }],
    ["an asset with a negative size", { ...recorded("terminal"), assets: [{ name: "x", size: -1, browser_download_url: "https://github.com/x" }] }],
    ["an asset with no name", { ...recorded("terminal"), assets: [{ size: 1, browser_download_url: "https://github.com/x" }] }],
    ["a digest that is no text", { ...recorded("terminal"), assets: [{ name: "x", size: 1, browser_download_url: "https://github.com/x", digest: 5 }] }],
  ])("refuses %s", (_what, answer) => {
    expect(() => trimRelease(answer)).toThrow();
  });
});

describe("fetchLatestRelease", () => {
  it("gives up after the time it is given", async () => {
    const never = (async (_input: string | URL | Request, init?: RequestInit) =>
      new Promise<Response>((_resolve, reject) => init?.signal?.addEventListener("abort", () => reject(init.signal?.reason)))) as typeof fetch;
    await expect(fetchLatestRelease("conectionist/romanian_whist_desktop", { fetch: never, timeoutMs: 20 })).rejects.toMatchObject({ name: "TimeoutError" });
  });
});

describe("a token that GitHub refuses", () => {
  const address = "conectionist/romanian_whist_desktop";
  /** Answers 401 to a request that carries a token, and the recorded answer to one that doesn't, unless `always` says refuse both. */
  function refusing(always = false) {
    const calls: Record<string, string>[] = [];
    const ask = (async (_input: string | URL | Request, init: RequestInit = {}) => {
      const headers = { ...(init.headers as Record<string, string>) };
      calls.push(headers);
      return always || headers.Authorization ? new Response("{}", { status: 401 }) : Response.json(recorded("desktop"));
    }) as typeof fetch;
    return { ask, calls };
  }

  it("is asked again once without it, and the live release is kept", async () => {
    const { ask, calls } = refusing();
    const release = await fetchLatestRelease(address, { token: "stale", fetch: ask });
    expect(release.tag_name).toBe("v2.3.0");
    expect(calls).toHaveLength(2);
    expect(calls[0].Authorization).toBe("Bearer stale");
    expect(calls[1]).not.toHaveProperty("Authorization");
    expect(calls[1].Accept).toBe("application/vnd.github+json");
  });

  it("gives the live data of a build that has a stale token, not the fallback", async () => {
    const { ask } = refusing();
    const releases = await run({ fetch: ask, env: { GITHUB_TOKEN: "stale" } }).result;
    expect([releases.desktop.source, releases.terminal.source]).toEqual(["live", "live"]);
  });

  it("is an error when there was no token to take away", async () => {
    const { ask, calls } = refusing(true);
    await expect(fetchLatestRelease(address, { fetch: ask })).rejects.toThrow(/answered 401/);
    expect(calls).toHaveLength(1);
  });

  it("is an error when it is refused without the token too", async () => {
    const { ask, calls } = refusing(true);
    await expect(fetchLatestRelease(address, { token: "stale", fetch: ask })).rejects.toThrow(/answered 401/);
    expect(calls).toHaveLength(2);
  });

  it("does not hide another failure behind a second request", async () => {
    const calls: number[] = [];
    const ask = (async () => {
      calls.push(1);
      return new Response("", { status: 403 });
    }) as typeof fetch;
    await expect(fetchLatestRelease(address, { token: "ok", fetch: ask })).rejects.toThrow(/answered 403/);
    expect(calls).toHaveLength(1);
  });
});

describe("getReleases", () => {
  it("asks once for each client, however often it is called", async () => {
    const ask = vi.fn(github().fetch);
    vi.stubGlobal("fetch", ask);
    vi.stubEnv("GITHUB_STEP_SUMMARY", "");
    vi.stubEnv("RELEASES_STRICT", "");
    const first = getReleases();
    expect(getReleases()).toBe(first);
    await first;
    await getReleases();
    expect(ask).toHaveBeenCalledTimes(2);
  });
});
