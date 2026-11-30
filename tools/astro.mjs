#!/usr/bin/env node
// Runs Astro for every npm script: node tools/astro.mjs [--pages] <astro arguments>.
// --pages builds as GitHub Pages serves it, with its address and base path, into build/pages-dist.

import { execFileSync, spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { PAGES_BASE_PATH, PAGES_OUT_DIR, PAGES_SITE_URL } from "./pages.mjs";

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
  process.env.SITE_URL = PAGES_SITE_URL;
  process.env.BASE_PATH = PAGES_BASE_PATH;
  process.env.OUT_DIR = PAGES_OUT_DIR;
}
fill("SITE_URL", "http://localhost:4321");
fill("BASE_PATH", "/");
fill("SITE_COMMIT", commit() || "unknown");

const astro = fileURLToPath(new URL("../node_modules/astro/bin/astro.mjs", import.meta.url));
const child = spawn(process.execPath, [astro, ...args], { cwd: root, stdio: "inherit" });

const signals = ["SIGINT", "SIGTERM", "SIGHUP"];
const forward = (signal) => child.kill(signal);
for (const signal of signals) {
  process.on(signal, forward);
}
child.on("exit", (code, signal) => {
  if (signal) {
    // Die of the same signal, so the caller sees a failure. The listeners would swallow it.
    for (const listened of signals) {
      process.off(listened, forward);
    }
    process.kill(process.pid, signal);
  } else {
    process.exit(code ?? 1);
  }
});
