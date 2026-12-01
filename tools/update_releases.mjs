#!/usr/bin/env node
// Refreshes src/data/releases.fallback.json, the answer the build uses when GitHub can't be asked:
// node tools/update_releases.mjs. GITHUB_TOKEN raises GitHub's limit of requests an hour.
// Nothing is written unless both releases have every file the page needs.

import { writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { links } from "../src/data/links.ts";
import { fetchLatestRelease } from "../src/data/release-fetch.ts";
import { clients, mapFiles } from "../src/data/release-files.ts";

const target = fileURLToPath(new URL("../src/data/releases.fallback.json", import.meta.url));
const repositoryOf = (client) => new URL(links.repos[client]).pathname.slice(1);

const releases = {};
let whole = true;
for (const client of clients) {
  const repository = repositoryOf(client);
  const release = await fetchLatestRelease(repository, { token: process.env.GITHUB_TOKEN, api: process.env.RELEASES_API_URL || undefined });
  const { missing, refused } = mapFiles(client, release, repository);
  for (const place of [...missing, ...refused.map((name) => `${name} (not under the repository's releases)`)]) {
    console.error(`${client} ${release.tag_name}: no file for ${place}`);
    whole = false;
  }
  console.log(`${client} ${release.tag_name}, published ${release.published_at}, ${release.assets.length} files`);
  releases[client] = release;
}

if (!whole) {
  console.error("Nothing written: a fallback without a file would send visitors to the releases page for it.");
  process.exit(1);
}
await writeFile(target, `${JSON.stringify(releases, null, 2)}\n`);
console.log(`Written: ${target}`);
