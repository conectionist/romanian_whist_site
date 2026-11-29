// Builds src/scripts/language-redirect.ts into one classic script, an IIFE. It has to run before
// the first paint, and a script Astro processes is a module, which runs after it.

import { createHash } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { build } from "vite";

const ENTRY = fileURLToPath(new URL("../src/scripts/language-redirect.ts", import.meta.url));
const MODULE = "virtual:language-script";
const DEV_PATH = "_language-redirect.js";

export async function buildLanguageScript() {
  const result = await build({
    configFile: false,
    logLevel: "warn",
    publicDir: false,
    build: {
      write: false,
      minify: true,
      // The IIFE format asks for a name, though the script exports nothing.
      lib: { entry: ENTRY, formats: ["iife"], name: "whistLanguage" },
    },
  });
  const chunks = [result].flat().flatMap((output) => output.output).filter((file) => file.type === "chunk");
  if (chunks.length !== 1) {
    throw new Error(`The language script built into ${chunks.length} scripts, not one.`);
  }
  return chunks[0].code;
}

export default function languageScript() {
  let code = "";
  let path = DEV_PATH;
  let base = "/";

  return {
    name: "language-script",
    hooks: {
      "astro:config:setup": async ({ command, config, updateConfig }) => {
        if (command === "build") {
          code = await buildLanguageScript();
          const hash = createHash("sha256").update(code).digest("hex").slice(0, 8);
          path = `${config.build.assets}/language.${hash}.js`;
        }
        updateConfig({
          vite: {
            plugins: [
              {
                name: "language-script-path",
                resolveId: (id) => (id === MODULE ? `\0${MODULE}` : undefined),
                load: (id) => (id === `\0${MODULE}` ? `export const languageScriptPath = ${JSON.stringify(path)};` : undefined),
              },
            ],
          },
        });
      },
      "astro:config:done": ({ config }) => {
        base = config.base.endsWith("/") ? config.base : `${config.base}/`;
      },
      "astro:server:setup": ({ server }) => {
        server.middlewares.use(async (request, response, next) => {
          if (request.url?.split("?")[0] !== base + DEV_PATH) {
            next();
            return;
          }
          try {
            const script = await buildLanguageScript();
            response.writeHead(200, { "Content-Type": "text/javascript; charset=utf-8", "Cache-Control": "no-store" });
            response.end(script);
          } catch (error) {
            next(error);
          }
        });
      },
      "astro:build:done": async ({ dir }) => {
        const file = new URL(path, dir);
        await mkdir(new URL("./", file), { recursive: true });
        await writeFile(file, code);
      },
    },
  };
}
