#!/usr/bin/env node
// Serves the build for GitHub Pages as Pages does: under the repository's name, with the root
// 404.html as the answer to every missing address, English ones included.

import { createReadStream, existsSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { PAGES_BASE_PATH as BASE, PAGES_OUT_DIR } from "../../../tools/pages.mjs";

const root = fileURLToPath(new URL(`../../../${PAGES_OUT_DIR}/`, import.meta.url));
const { values } = parseArgs({ options: { port: { type: "string" } } });
if (!values.port) {
  console.error("Usage: node tests/e2e/support/pages-server.mjs --port PORT");
  process.exit(2);
}

const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".ico": "image/x-icon",
  ".webp": "image/webp",
  ".avif": "image/avif",
  ".webm": "video/webm",
  ".mp4": "video/mp4",
  ".woff2": "font/woff2",
  ".xml": "application/xml",
  ".txt": "text/plain; charset=utf-8",
};

function send(response, status, file) {
  response.writeHead(status, { "Content-Type": TYPES[extname(file)] ?? "application/octet-stream" });
  createReadStream(file).pipe(response);
}

createServer((request, response) => {
  const path = decodeURIComponent(new URL(request.url ?? "/", "http://localhost").pathname);
  const inside = path.startsWith(BASE) ? normalize(path.slice(BASE.length)) : null;
  if (inside !== null && !inside.startsWith("..")) {
    const file = join(root, inside);
    if (existsSync(file) && statSync(file).isFile()) {
      send(response, 200, file);
      return;
    }
    if (existsSync(join(file, "index.html"))) {
      if (path.endsWith("/")) {
        send(response, 200, join(file, "index.html"));
      } else {
        response.writeHead(301, { Location: `${path}/` });
        response.end();
      }
      return;
    }
  }
  send(response, 404, join(root, "404.html"));
}).listen(Number(values.port), "127.0.0.1");
