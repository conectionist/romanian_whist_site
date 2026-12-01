#!/usr/bin/env node
// Checks the Downloads pages against GitHub: node tools/check_downloads.mjs [DIR | --url BASE].
// It reads the built pages, from DIR (dist by default) or from a running site, asks GitHub for
// the latest release of each client, and checks that every download link is a file of it, with
// its name, address, size and digest, that no file is missing or extra, that the badge names the
// release, and that each file answers with the size GitHub gives. GITHUB_TOKEN raises GitHub's
// limit of requests an hour. It needs the network, so it is no part of the build.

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
 * Every problem of the pages against the releases, as lines. `pages` are { name, html };
 * `releases` is each client's release as release-fetch.ts trims it; `head` answers
 * { status, size } for a file's address.
 */
export async function problemsOf({ pages, releases, head }) {
  const problems = [];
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
      problems.push(`${file.name} did not answer: ${error.message}`);
      continue;
    }
    if (answer.status !== 200) {
      problems.push(`${file.name} answers ${answer.status}`);
    } else if (answer.size !== file.size) {
      problems.push(`${file.name} answers with ${answer.size} bytes, GitHub says ${file.size}`);
    }
  }
  return problems;
}

async function headOf(url) {
  const response = await fetch(url, { method: "HEAD", redirect: "follow", signal: AbortSignal.timeout(30_000) });
  return { status: response.status, size: Number(response.headers.get("content-length")) };
}

async function main() {
  const { values, positionals } = parseArgs({ options: { url: { type: "string" }, base: { type: "string" } }, allowPositionals: true });
  const base = (values.base ?? process.env.BASE_PATH ?? "/").replace(/\/?$/, "/");
  const root = resolve(fileURLToPath(new URL("..", import.meta.url)), positionals[0] ?? process.env.OUT_DIR ?? "dist");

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
        pages.push({ name, html: await readFile(join(root, base === "/" ? "" : base, path, "index.html"), "utf8") });
      }
    } catch (error) {
      console.error(`FAIL   ${name}: the page could not be read: ${error.message}`);
      process.exit(1);
    }
  }

  const releases = {};
  for (const client of clients) {
    releases[client] = await fetchLatestRelease(repositoryOf(client), { token: process.env.GITHUB_TOKEN, api: process.env.RELEASES_API_URL || undefined });
    console.log(`GitHub: ${client} ${releases[client].tag_name}, published ${releases[client].published_at}`);
  }
  for (const { name, html } of pages) {
    console.log(`${name}: the cards were built from ${[...new Set(pageFacts(html).sources)].join(" and ") || "no release data"}`);
  }

  const problems = await problemsOf({ pages, releases, head: headOf });
  for (const problem of problems) {
    console.error(`FAIL   ${problem}`);
  }
  console.log(problems.length === 0 ? `Every download link of the ${pages.length} pages is a file of the latest release, and the files answer.` : `${problems.length} problems.`);
  process.exit(problems.length === 0 ? 0 : 1);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  await main();
}
