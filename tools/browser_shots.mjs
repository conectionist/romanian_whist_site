#!/usr/bin/env node
// Takes the browser client's four look pictures: node tools/browser_shots.mjs --dir EXPORT --out DIR.
// EXPORT holds the client with its look page built (`vite build --mode look`, into dist-look).
// The page draws the game from fixtures with no server; each picture is the window at 1920 x 1080.

import { spawn } from "node:child_process";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { chromium } from "@playwright/test";

const SHOTS = [
  ["menu", "browser-menu.png"],
  ["hand-8-cards", "browser-hand-8-cards.png"],
  ["sheet-online", "browser-sheet-online.png"],
  ["sheet-lobby", "browser-sheet-lobby.png"],
];

const { values } = parseArgs({ options: { dir: { type: "string" }, out: { type: "string" }, port: { type: "string", default: "4174" } } });
if (!values.dir || !values.out) {
  console.error("Usage: node tools/browser_shots.mjs --dir EXPORT --out DIR [--port 4174]");
  process.exit(2);
}
const dir = resolve(values.dir);
const out = resolve(values.out);
const origin = `http://127.0.0.1:${values.port}`;

const vite = join(dir, "node_modules", "vite", "bin", "vite.js");
const preview = spawn(process.execPath, [vite, "preview", "--mode", "look", "--outDir", "dist-look", "--host", "127.0.0.1", "--port", values.port, "--strictPort"], {
  cwd: dir,
  stdio: ["ignore", "inherit", "inherit"],
});
let ended = false;
preview.on("exit", () => {
  ended = true;
});

async function waitForPreview() {
  const until = Date.now() + 30_000;
  for (;;) {
    if (ended) {
      throw new Error(`vite preview stopped before it answered on ${origin}`);
    }
    try {
      if ((await fetch(`${origin}/look.html`)).ok) {
        return;
      }
    } catch {
      // Not listening yet.
    }
    if (Date.now() > until) {
      throw new Error(`${origin}/look.html did not answer within 30 s`);
    }
    await new Promise((done) => setTimeout(done, 300));
  }
}

try {
  await waitForPreview();
  const browser = await chromium.launch();
  try {
    // The look page names a time of day in one of its banners; UTC makes it the same on every machine.
    const context = await browser.newContext({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1, timezoneId: "UTC" });
    for (const [shot, file] of SHOTS) {
      const page = await context.newPage();
      await page.goto(`${origin}/look.html?shot=${shot}`);
      await page.waitForSelector("body[data-ready]");
      await page.evaluate(() => document.fonts.ready);
      await page.screenshot({ path: join(out, file), animations: "disabled" });
      console.log(`${file}`);
      await page.close();
    }
  } finally {
    await browser.close();
  }
} finally {
  preview.kill("SIGTERM");
}
