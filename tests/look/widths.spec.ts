import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { test } from "@playwright/test";
import { langs, pages } from "../e2e/support/site";
import { openPage, outDir, widths } from "./support";

// Every page and both 404 pages, in both languages, at each of the six widths, for a look at them side by side.
const folder = join(outDir, "widths");
mkdirSync(folder, { recursive: true });

for (const width of widths) {
  for (const lang of langs) {
    for (const id of [...pages.map((page) => page.id), "notFound" as const]) {
      const name = `${lang}-${id === "notFound" ? "404" : id}-w${width.name}`;
      test(name, async ({ browser }) => {
        const page = await openPage(browser, width, lang, id);
        await page.screenshot({ path: join(folder, `${name}.png`), fullPage: true, animations: "disabled" });
        await page.context().close();
      });
    }
  }
}
