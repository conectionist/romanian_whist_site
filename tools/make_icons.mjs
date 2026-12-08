#!/usr/bin/env node
// Makes the PNG and ICO icons in public/ from public/favicon.svg: node tools/make_icons.mjs.
// The output is committed, so this runs again only when the SVG changes.

import { readFile, writeFile } from "node:fs/promises";
import sharp from "sharp";

const dir = new URL("../public/", import.meta.url);
const svg = await readFile(new URL("favicon.svg", dir));

const png = (size) => sharp(svg, { density: (72 * size) / 64 }).resize(size, size).png({ compressionLevel: 9 }).toBuffer();

// An ICO file that holds one PNG picture, which every browser that asks for /favicon.ico reads.
function ico(picture, size) {
  const header = Buffer.alloc(22);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(1, 4);
  header.writeUInt8(size, 6);
  header.writeUInt8(size, 7);
  header.writeUInt16LE(1, 10);
  header.writeUInt16LE(32, 12);
  header.writeUInt32LE(picture.length, 14);
  header.writeUInt32LE(header.length, 18);
  return Buffer.concat([header, picture]);
}

await writeFile(new URL("favicon.ico", dir), ico(await png(32), 32));
await writeFile(new URL("apple-touch-icon.png", dir), await png(180));
await writeFile(new URL("icon-192.png", dir), await png(192));
await writeFile(new URL("icon-512.png", dir), await png(512));
console.log("favicon.ico, apple-touch-icon.png, icon-192.png and icon-512.png written into public/.");
