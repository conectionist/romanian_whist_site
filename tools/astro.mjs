#!/usr/bin/env node
// Runs Astro for every npm script: node tools/astro.mjs [--pages] <astro arguments>.
// --pages builds as GitHub Pages serves it, with its address and base path, into build/pages-dist.

import { execFileSync, spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const args = process.argv.slice(2);
const pages = args[0] === "--pages";
if (pages) {
  args.shift();
}

function commit() {
  try {
    return execFileSync("git", ["rev-parse", "--short", "HEAD"], { cwd: root, stdio: ["ignore", "pipe", "ignore"] }).toString().trim();
  } catch {
    return "";
  }
}

// An empty variable counts as unset: a compose file or a workflow passes one on empty.
function fill(name, value) {
  if (!process.env[name]) {
    process.env[name] = value;
  }
}

// Astro's image step otherwise runs as many tasks at once as the machine has cores.
process.env.UV_THREADPOOL_SIZE = "2";
process.env.VIPS_CONCURRENCY = "1";

if (pages) {
  process.env.SITE_URL = "https://conectionist.github.io";
  process.env.BASE_PATH = "/romanian_whist_site/";
  process.env.OUT_DIR = "build/pages-dist";
}
fill("SITE_URL", "http://localhost:4321");
fill("BASE_PATH", "/");
fill("SITE_COMMIT", commit() || "unknown");

const astro = fileURLToPath(new URL("../node_modules/astro/bin/astro.mjs", import.meta.url));
const child = spawn(process.execPath, [astro, ...args], { cwd: root, stdio: "inherit" });

for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"]) {
  process.on(signal, () => child.kill(signal));
}
child.on("exit", (code, signal) => {
  if (signal) {
    process.kill(process.pid, signal);
  } else {
    process.exit(code ?? 1);
  }
});
