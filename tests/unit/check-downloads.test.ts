import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { createServer } from "node:http";
import { exitCodeOf, headOf, pageFacts, problemsOf, releaseFiles } from "../../tools/check_downloads.mjs";
import { trimRelease, type Release } from "../../src/data/release-fetch";
import { mapFiles, systems, type Client } from "../../src/data/release-files";

const release = (client: Client): Release => trimRelease(JSON.parse(readFileSync(new URL(`./fixtures/${client}-latest.json`, import.meta.url), "utf8")));
const releases = { desktop: release("desktop"), terminal: release("terminal") };
const repositories = { desktop: "conectionist/romanian_whist_desktop", terminal: "conectionist/romanian_whist_terminal" } as const;

/** A Downloads page as the site writes it, from the releases, with what a test wants changed. */
function page(change: (html: string) => string = (html) => html, from = releases): string {
  const cards = (["desktop", "terminal"] as const)
    .map((client) => {
      const { files } = mapFiles(client, from[client], repositories[client]);
      const panels = systems
        .flatMap((system) => files[system])
        .map(
          (file) =>
            `<div class="download"><a class="button" href="${file.url}" data-file="${file.name}" data-size="${file.size}"${file.sha256 ? ` data-sha256="${file.sha256}"` : ""}>Download</a>` +
            `<dl><dd class="file"><span class="name">${file.name}</span><span class="size"> · 1 MB</span></dd>${file.sha256 ? `<dd class="sha">${file.sha256}</dd>` : ""}</dl></div>`,
        )
        .join("");
      return `<li data-release-card="true" data-client="${client}" data-release-source="live"><span class="badge"><span>${from[client].tag_name}</span> · <time datetime="${from[client].published_at}">a day</time></span>${panels}</li>`;
    })
    .join("");
  return change(`<ul>${cards}</ul>`);
}

/** Every file answers with its size, unless a test says otherwise. */
const answering = (change: (url: string) => { status: number; size: number | null } | undefined = () => undefined) => async (url: string) => {
  const size = Object.values(releases).flatMap((one) => one.assets).find((asset) => asset.browser_download_url === url)?.size ?? 0;
  return change(url) ?? { status: 200, size };
};

const found = (html: string, head = answering(), from = releases) => problemsOf({ pages: [{ name: "en", html }], releases: from, head });
const check = async (html: string, head = answering(), from = releases) => (await found(html, head, from)).problems;

describe("pageFacts", () => {
  it("reads each download link's facts, the badges, the days and where the cards came from", () => {
    const facts = pageFacts(page());
    expect(facts.downloads).toHaveLength(7);
    expect(facts.downloads[0]).toEqual({
      href: "https://github.com/conectionist/romanian_whist_desktop/releases/download/v2.3.0/romanian_whist_desktop-2.3.0-windows.zip",
      file: "romanian_whist_desktop-2.3.0-windows.zip",
      size: "30934012",
      sha256: "c32344a2d19d90f5760e48b027e476188136b2b3da1871048f5c20226b50e0db",
    });
    expect(facts.badges).toEqual(["v2.3.0", "v2.5.7"]);
    expect(facts.times).toEqual(["2026-12-01T11:56:14Z", "2026-11-24T11:21:49Z"]);
    expect(facts.sources).toEqual(["live", "live"]);
  });

  it("takes a link with no digest as having none", () => {
    expect(pageFacts('<a href="/x" data-file="x" data-size="1">x</a>').downloads).toEqual([{ href: "/x", file: "x", size: "1", sha256: null }]);
  });
});

describe("what a file's answer says", () => {
  const windows = "romanian_whist_desktop-2.3.0-windows.zip";
  const only = (answer: { status: number; size: number | null }) => answering((address) => (address.endsWith(windows) ? answer : undefined));

  it.each([404, 410])("takes a %i as a finding: the file is gone", async (status) => {
    const result = await found(page(), only({ status, size: 0 }));
    expect(result.problems).toEqual([`${windows} answers ${status}`]);
    expect(result.unchecked).toEqual([]);
    expect(exitCodeOf(result)).toBe(20);
  });

  it("takes a 200 with another length than GitHub's as a finding", async () => {
    const result = await found(page(), only({ status: 200, size: 5 }));
    expect(result.problems).toEqual([`${windows} answers with 5 bytes, GitHub says 30934012`]);
    expect(exitCodeOf(result)).toBe(20);
  });

  it.each([403, 429, 500, 503])("takes a %i as no verdict: GitHub refused, which says nothing of the file", async (status) => {
    const result = await found(page(), only({ status, size: 0 }));
    expect(result.problems).toEqual([]);
    expect(result.unchecked).toEqual([`${windows} answers ${status}, which says nothing of the file`]);
    expect(exitCodeOf(result)).toBe(2);
  });

  it("takes a 200 with no Content-Length as no verdict, not as a file of no bytes", async () => {
    const result = await found(page(), only({ status: 200, size: null }));
    expect(result.problems).toEqual([]);
    expect(result.unchecked).toEqual([`${windows} answers with no Content-Length`]);
    expect(exitCodeOf(result)).toBe(2);
  });

  it("takes a request that threw or timed out as no verdict", async () => {
    const hangsUp = async (address: string) => {
      if (address.endsWith(windows)) {
        throw new Error("timed out");
      }
      return answering()(address);
    };
    expect(exitCodeOf(await found(page(), hangsUp))).toBe(2);
  });
});

describe("headOf", () => {
  it("tells an answer with no Content-Length from one of 0 bytes", async () => {
    const server = createServer((request, response) => {
      response.writeHead(request.url === "/empty" ? 200 : 503, request.url === "/empty" ? { "content-length": "0" } : {});
      response.end();
    });
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    const origin = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
    try {
      expect(await headOf(`${origin}/empty`)).toEqual({ status: 200, size: 0 });
      expect(await headOf(`${origin}/none`)).toEqual({ status: 503, size: null });
    } finally {
      server.close();
    }
  });
});

describe("exitCodeOf", () => {
  const windows = "romanian_whist_desktop-2.3.0-windows.zip";
  const refused = answering((address) => (address.endsWith(windows) ? { status: 429, size: 0 } : undefined));
  const older = { ...releases, desktop: { ...releases.desktop, tag_name: "v2.1.2", published_at: "2026-11-25T00:00:00Z" } };

  it("is 0 when every link is the latest release's and every file answers", async () => {
    expect(exitCodeOf(await found(page()))).toBe(0);
  });

  it("is 20, a code Node never uses itself, when the pages' links are not the latest release's, as the image of a version that a client has since released over", async () => {
    expect(exitCodeOf(await found(page(), answering(), older))).toBe(20);
  });

  it("is 2 when only a file's answer said nothing, so that the check is no verdict on the pages", async () => {
    expect(exitCodeOf(await found(page(), refused))).toBe(2);
  });

  it("is 20 when the links are wrong, whether or not a file's answer said anything", async () => {
    expect(exitCodeOf(await found(page(), refused, older))).toBe(20);
  });
});

describe("releaseFiles", () => {
  it("names every file of both releases", () => {
    const rows = releaseFiles(releases).split("\n");
    expect(rows.slice(0, 2)).toEqual(["| Client | Release | File | Bytes | Digest |", "|---|---|---|---|---|"]);
    const wanted = (["desktop", "terminal"] as const).flatMap((client) => releases[client].assets.map((asset) => ({ client, asset })));
    expect(rows).toHaveLength(2 + wanted.length);
    expect(wanted.length).toBeGreaterThanOrEqual(7);
    wanted.forEach(({ client, asset }, index) => {
      expect(rows[2 + index]).toBe(`| ${client} | ${releases[client].tag_name} | ${asset.name} | ${asset.size.toLocaleString("en-US")} | ${asset.digest} |`);
    });
    expect(rows).toContain("| desktop | v2.3.0 | romanian_whist_desktop-2.3.0-windows.zip | 30,934,012 | sha256:c32344a2d19d90f5760e48b027e476188136b2b3da1871048f5c20226b50e0db |");
    // A file GitHub gives no digest for is still named.
    const bare = { ...releases, terminal: { ...releases.terminal, assets: releases.terminal.assets.map((asset) => ({ ...asset, digest: null })) } };
    expect(releaseFiles(bare).split("\n").pop()).toMatch(/ \| none \|$/);
  });
});

describe("problemsOf", () => {
  it("passes pages whose links are the latest release's files, and that answer", async () => {
    expect(await check(page())).toEqual([]);
  });

  it("fails a link with another size, digest or name than GitHub's", async () => {
    expect((await check(page((html) => html.replace('data-size="30934012"', 'data-size="30934013"')))).join("\n")).toContain("has size 30934013, GitHub says 30934012");
    expect((await check(page((html) => html.replace(/data-sha256="c32344a2/, 'data-sha256="c32344a3')))).join("\n")).toContain("has digest c32344a3");
    expect((await check(page((html) => html.replace('data-file="romanian_whist_desktop-2.3.0-windows.zip"', 'data-file="other.zip"')))).join("\n")).toContain('is named "other.zip"');
  });

  it("fails a link with no digest where GitHub has one", async () => {
    expect((await check(page((html) => html.replace(/ data-sha256="c32344a2[0-9a-f]*"/, "")))).join("\n")).toContain("has digest null");
  });

  it("fails a file that is missing, and a link to a file that the release doesn't have", async () => {
    const missing = page((html) => html.replace(/<div class="download"><a class="button" href="[^"]*-linux-x86_64\.AppImage".*?<\/div>/, ""));
    expect((await check(missing)).join("\n")).toContain("no link to romanian_whist_desktop-2.3.0-linux-x86_64.AppImage");
    const extra = page((html) => html.replace("</ul>", '<li><a href="https://github.com/conectionist/romanian_whist_desktop/releases/download/v2.1.2/old.zip" data-file="old.zip" data-size="1">x</a></li></ul>'));
    expect((await check(extra)).join("\n")).toContain("old.zip is no file of desktop v2.3.0");
  });

  it("fails a page built from an older release: its badge, day and files", async () => {
    const older = { ...releases, desktop: { ...releases.desktop, tag_name: "v2.1.2", published_at: "2026-11-25T00:00:00Z" } };
    const problems = (await check(page(), answering(), older)).join("\n");
    expect(problems).toContain("no badge names desktop v2.1.2");
    expect(problems).toContain("no date is 2026-11-25T00:00:00Z");
  });

  it("fails a name or a digest that the page does not show", async () => {
    const hidden = page((html) => html.replace(/<span class="name">romanian_whist_desktop-2\.3\.0-windows\.zip<\/span>/, ""));
    expect((await check(hidden)).join("\n")).toContain("romanian_whist_desktop-2.3.0-windows.zip is not shown");
    const noDigest = page((html) => html.replace(/<dd class="sha">c32344a2[0-9a-f]*<\/dd>/, ""));
    expect((await check(noDigest)).join("\n")).toContain("the digest of romanian_whist_desktop-2.3.0-windows.zip is not shown");
  });

  it("fails a file that answers with an error or with another size", async () => {
    const windows = "romanian_whist_desktop-2.3.0-windows.zip";
    const url = (name: string) => `https://github.com/conectionist/romanian_whist_desktop/releases/download/v2.3.0/${name}`;
    expect((await check(page(), answering((address) => (address === url(windows) ? { status: 404, size: 0 } : undefined)))).join("\n")).toContain(`${windows} answers 404`);
    expect((await check(page(), answering((address) => (address === url(windows) ? { status: 200, size: 5 } : undefined)))).join("\n")).toContain(`${windows} answers with 5 bytes, GitHub says 30934012`);
  });

  it("keeps a file that did not answer at all apart from the problems, as a file it could not check", async () => {
    const windows = "romanian_whist_desktop-2.3.0-windows.zip";
    const hangsUp = async (address: string) => {
      if (address.endsWith(windows)) {
        throw new Error("socket hang up");
      }
      return answering()(address);
    };
    const result = await found(page(), hangsUp);
    expect(result.problems).toEqual([]);
    expect(result.unchecked).toEqual([`${windows} did not answer: socket hang up`]);
  });

  it("fails a release that has no file for a system", async () => {
    const poor = { ...releases, terminal: { ...releases.terminal, assets: releases.terminal.assets.filter((asset) => !asset.name.endsWith("-macos")) } };
    expect((await check(page(), answering(), poor)).join("\n")).toContain("terminal v2.5.7: GitHub has no usable file for macos, -macos");
  });

  it("checks every page it is given", async () => {
    const { problems } = await problemsOf({ pages: [{ name: "ro", html: page() }, { name: "en", html: page((html) => html.replace(/<li data-release-card="true" data-client="terminal".*<\/li>/, "")) }], releases, head: answering() });
    expect(problems.every((line) => line.startsWith("en: "))).toBe(true);
    expect(problems.length).toBeGreaterThan(3);
  });
});
