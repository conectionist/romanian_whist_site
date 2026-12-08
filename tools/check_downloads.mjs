#!/usr/bin/env node
// Checks the Downloads pages against the latest releases on GitHub: node tools/check_downloads.mjs [DIR | --url BASE].
// Every download link must be a file of its release, with its name, address, size and digest, and must answer.
// Exit 0: all right. 20: a link or a file is wrong. Any other code: it could not check. GITHUB_TOKEN raises GitHub's limit.

import { appendFileSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { links } from "../src/data/links.ts";
import { fetchLatestRelease } from "../src/data/release-fetch.ts";
import { clients, mapFiles, systems } from "../src/data/release-files.ts";
import { tags } from "./check_links.mjs";

const repositoryOf = (client) => new URL(links.repos[client]).pathname.slice(1);
const PAGES = [
  { name: "ro", path: "downloads/" },
  { name: "en", path: "en/downloads/" },
];

/** What a Downloads page says of its files: each download link with the facts it carries, and the badges. */
export function pageFacts(html) {
  const all = tags(html);
  return {
    downloads: all
      .filter((tag) => tag.name === "a" && tag.attributes.has("data-file"))
      .map((tag) => ({
        href: tag.attributes.get("href") ?? "",
        file: tag.attributes.get("data-file") ?? "",
        size: tag.attributes.get("data-size") ?? "",
        sha256: tag.attributes.get("data-sha256") ?? null,
      })),
    sources: all.filter((tag) => tag.attributes.has("data-release-source")).map((tag) => tag.attributes.get("data-release-source")),
    times: all.filter((tag) => tag.name === "time").map((tag) => tag.attributes.get("datetime") ?? ""),
    badges: [...html.matchAll(/<span class="badge"[^>]*><span[^>]*>([^<]*)<\/span>/g)].map(([, tag]) => tag),
  };
}

/**
 * What the pages get wrong against the releases, as lines: `problems`, and `unchecked` for an answer that says
 * nothing of the file: no answer, a refusal, a server error, or no Content-Length. Only a 404 or 410, or a length
 * that is not GitHub's size, is a finding. `pages` are { name, html }; `releases` is each client's release as
 * release-fetch.ts trims it; `head` answers { status, size } for a file's address, with a size of null for no header.
 */
export async function problemsOf({ pages, releases, head }) {
  const problems = [];
  const unchecked = [];
  const expected = new Map();
  for (const client of clients) {
    const repository = repositoryOf(client);
    const { files, missing, refused } = mapFiles(client, releases[client], repository);
    for (const place of [...missing, ...refused]) {
      problems.push(`${client} ${releases[client].tag_name}: GitHub has no usable file for ${place}`);
    }
    for (const file of systems.flatMap((system) => files[system])) {
      expected.set(file.url, { client, repository, file });
    }
  }

  for (const { name, html } of pages) {
    const facts = pageFacts(html);
    const fail = (message) => problems.push(`${name}: ${message}`);
    for (const client of clients) {
      const release = releases[client];
      const wanted = [...expected.values()].filter((entry) => entry.client === client).map((entry) => entry.file);
      const on = facts.downloads.filter((link) => link.href.startsWith(`https://github.com/${repositoryOf(client)}/`));
      for (const file of wanted) {
        const links = on.filter((link) => link.href === file.url);
        if (links.length === 0) {
          fail(`no link to ${file.name}`);
        }
        for (const link of links) {
          if (link.file !== file.name) {
            fail(`${file.url} is named ${JSON.stringify(link.file)}, not ${file.name}`);
          }
          if (link.size !== String(file.size)) {
            fail(`${file.name} has size ${link.size}, GitHub says ${file.size}`);
          }
          if (link.sha256 !== file.sha256) {
            fail(`${file.name} has digest ${link.sha256}, GitHub says ${file.sha256}`);
          }
        }
        if (!html.includes(`>${file.name}<`)) {
          fail(`${file.name} is not shown as the file's name`);
        }
        if (file.sha256 && !html.includes(`>${file.sha256}<`)) {
          fail(`the digest of ${file.name} is not shown`);
        }
      }
      for (const link of on) {
        if (!wanted.some((file) => file.url === link.href)) {
          fail(`${link.href} is no file of ${client} ${release.tag_name}`);
        }
      }
      if (!facts.badges.includes(release.tag_name)) {
        fail(`no badge names ${client} ${release.tag_name} (it has ${JSON.stringify(facts.badges)})`);
      }
      if (!facts.times.includes(release.published_at)) {
        fail(`no date is ${release.published_at}, ${client}'s`);
      }
    }
  }

  for (const [url, { file }] of expected) {
    let answer;
    try {
      answer = await head(url);
    } catch (error) {
      unchecked.push(`${file.name} did not answer: ${error.message}`);
      continue;
    }
    if (answer.status === 404 || answer.status === 410) {
      problems.push(`${file.name} answers ${answer.status}`);
    } else if (answer.status !== 200) {
      unchecked.push(`${file.name} answers ${answer.status}, which says nothing of the file`);
    } else if (answer.size === null) {
      unchecked.push(`${file.name} answers with no Content-Length`);
    } else if (answer.size !== file.size) {
      problems.push(`${file.name} answers with ${answer.size} bytes, GitHub says ${file.size}`);
    }
  }
  return { problems, unchecked };
}

/**
 * 20 for a wrong link or file, even when another file could not be reached; 2 for a clean run with a gap, which is no verdict.
 * Node exits 1 itself when the script fails before main runs, so 1 is not a finding.
 */
export function exitCodeOf({ problems, unchecked }) {
  return problems.length > 0 ? 20 : unchecked.length > 0 ? 2 : 0;
}

/** Every file of both releases, one row each, as a Markdown table: client, release, file name, size and digest. */
export function releaseFiles(releases) {
  const rows = clients.flatMap((client) =>
    releases[client].assets.map((asset) => `| ${client} | ${releases[client].tag_name} | ${asset.name} | ${asset.size.toLocaleString("en-US")} | ${asset.digest ?? "none"} |`),
  );
  return ["| Client | Release | File | Bytes | Digest |", "|---|---|---|---|---|", ...rows].join("\n");
}

/** What a HEAD request to a file says: its status, and its length, or null when the answer names none. */
export async function headOf(url) {
  const response = await fetch(url, { method: "HEAD", redirect: "follow", signal: AbortSignal.timeout(30_000) });
  const length = response.headers.get("content-length");
  return { status: response.status, size: length === null ? null : Number(length) };
}

async function main() {
  const { values, positionals } = parseArgs({ options: { url: { type: "string" } }, allowPositionals: true });
  // Astro writes the pages at the root of its output folder, whatever the base path is; an empty OUT_DIR is none.
  const root = resolve(fileURLToPath(new URL("..", import.meta.url)), positionals[0] || process.env.OUT_DIR || "dist");

  const pages = [];
  for (const { name, path } of PAGES) {
    try {
      if (values.url) {
        const response = await fetch(new URL(path, values.url.replace(/\/?$/, "/")), { signal: AbortSignal.timeout(30_000) });
        if (!response.ok) {
          throw new Error(`answered ${response.status}`);
        }
        pages.push({ name, html: await response.text() });
      } else {
        pages.push({ name, html: await readFile(join(root, path, "index.html"), "utf8") });
      }
    } catch (error) {
      console.error(`UNABLE ${name}: the page could not be read: ${error.message}`);
      return 2;
    }
  }

  const releases = {};
  let asking = "";
  try {
    for (const client of clients) {
      asking = client;
      releases[client] = await fetchLatestRelease(repositoryOf(client), { token: process.env.GITHUB_TOKEN, api: process.env.RELEASES_API_URL || undefined });
      console.log(`GitHub: ${client} ${releases[client].tag_name}, published ${releases[client].published_at}`);
    }
  } catch (error) {
    console.error(`UNABLE GitHub could not be asked for the ${asking} release: ${error.message}`);
    return 2;
  }
  for (const { name, html } of pages) {
    console.log(`${name}: the cards were built from ${[...new Set(pageFacts(html).sources)].join(" and ") || "no release data"}`);
  }

  const result = await problemsOf({ pages, releases, head: headOf });
  for (const problem of result.problems) {
    console.error(`FAIL   ${problem}`);
  }
  for (const line of result.unchecked) {
    console.error(`UNABLE ${line}`);
  }
  // The files are named whether the pages are right or not, so that a run says what GitHub has.
  const table = releaseFiles(releases);
  console.log(`\nThe files of the latest releases:\n\n${table}\n`);
  if (process.env.GITHUB_STEP_SUMMARY) {
    appendFileSync(process.env.GITHUB_STEP_SUMMARY, `### The latest releases on GitHub\n\n${table}\n\n`);
  }
  const code = exitCodeOf(result);
  console.log(
    code === 0
      ? `Every download link of the ${pages.length} pages is a file of the latest release, and the files answer.`
      : code === 20
        ? `${result.problems.length} problems.`
        : `${result.unchecked.length} files gave no answer that says anything of them, so the check is no verdict.`,
  );
  return code;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  // A failure of the check itself is no finding about the site.
  let code = 2;
  try {
    code = await main();
  } catch (error) {
    console.error(`UNABLE the check failed: ${error.message}`);
  }
  process.exit(code);
}
