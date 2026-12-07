#!/usr/bin/env node
// Takes the two sharing pictures, public/og/ro.jpg and public/og/en.jpg: node tools/make_og.mjs [--port 4393].
// It starts the dev server, which alone has the pages of src/og/, draws each at 1200 x 630 in
// Chromium and stops the server. Run it again when the title or the tagline of Home changes.

import { spawn } from "node:child_process";
import { mkdir, writeFile } from "node:fs/promises";
import { connect } from "node:net";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { chromium } from "@playwright/test";
import sharp from "sharp";

const LANGUAGES = ["ro", "en"];
// A sharing picture is fetched by every service a link is pasted into, and some refuse a large one.
const MAX_BYTES = 300_000;
const root = fileURLToPath(new URL("..", import.meta.url));

const { values } = parseArgs({ options: { port: { type: "string", default: "4393" } } });
const origin = `http://127.0.0.1:${values.port}`;

/** Whether something already listens on the port. */
function portInUse(port) {
  return new Promise((resolve) => {
    const socket = connect({ port, host: "127.0.0.1" });
    socket.once("connect", () => {
      socket.destroy();
      resolve(true);
    });
    socket.once("error", () => resolve(false));
  });
}

// Astro's dev server moves to the next port when its own is taken, and the pictures would then be drawn
// from whatever answers on this one.
if (await portInUse(Number(values.port))) {
  console.error(`Something already answers on port ${values.port}, so nothing was drawn. Stop it, or pick another port with --port.`);
  process.exit(1);
}

const astro = fileURLToPath(new URL("astro.mjs", import.meta.url));
const server = spawn(process.execPath, [astro, "dev", "--ignore-lock", "--host", "127.0.0.1", "--port", values.port], {
  cwd: root,
  stdio: ["ignore", "ignore", "inherit"],
});
let ended = false;
server.on("exit", () => {
  ended = true;
});

/** Stops the dev server, and waits for it, so that the port is free when this ends. */
function stopServer() {
  return new Promise((done) => {
    if (ended) {
      done();
      return;
    }
    server.once("exit", done);
    server.kill("SIGTERM");
    setTimeout(() => server.kill("SIGKILL"), 5000).unref();
  });
}

// A signal does not reach the finally block below: the browser and the server are stopped here, and the script
// dies of the same signal, as tools/astro.mjs does, so that the caller sees a failure.
let browser = null;
for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"]) {
  process.once(signal, async () => {
    await browser?.close().catch(() => undefined);
    await stopServer();
    process.kill(process.pid, signal);
  });
}

async function waitForServer() {
  const until = Date.now() + 90_000;
  for (;;) {
    if (ended) {
      throw new Error(`The dev server stopped before it answered on ${origin}.`);
    }
    try {
      if ((await fetch(`${origin}/og-card-ro/`)).ok) {
        return;
      }
    } catch {
      // Not listening yet.
    }
    if (Date.now() > until) {
      throw new Error(`${origin}/og-card-ro/ did not answer within 90 s`);
    }
    await new Promise((done) => setTimeout(done, 500));
  }
}

/** The picture as a JPEG at the best quality that keeps it under the limit. */
async function jpeg(png) {
  for (let quality = 85; quality >= 50; quality -= 5) {
    const bytes = await sharp(png).jpeg({ quality, mozjpeg: true }).toBuffer();
    if (bytes.length <= MAX_BYTES) {
      return { bytes, quality };
    }
  }
  throw new Error(`The picture is over ${MAX_BYTES} bytes even at quality 50`);
}

try {
  await waitForServer();
  const out = fileURLToPath(new URL("../public/og/", import.meta.url));
  await mkdir(out, { recursive: true });
  // The signals are handled above, which closes the browser before the server.
  browser = await chromium.launch({ handleSIGINT: false, handleSIGTERM: false, handleSIGHUP: false });
  try {
    const context = await browser.newContext({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
    for (const lang of LANGUAGES) {
      const page = await context.newPage();
      await page.goto(`${origin}/og-card-${lang}/`);
      // The dev server has no policy, so the style is allowed, and its toolbar would be in the picture.
      await page.addStyleTag({ content: "astro-dev-toolbar { display: none !important }" });
      await page.evaluate(async () => {
        await document.fonts.ready;
        await Promise.all([...document.images].map((image) => image.decode()));
      });
      const { bytes, quality } = await jpeg(await page.screenshot({ type: "png", animations: "disabled" }));
      await writeFile(`${out}${lang}.jpg`, bytes);
      console.log(`public/og/${lang}.jpg  ${bytes.length} bytes, quality ${quality}`);
      await page.close();
    }
  } finally {
    await browser.close();
  }
} finally {
  await stopServer();
}
