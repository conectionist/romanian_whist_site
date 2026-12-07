import { en } from "../../src/i18n/en";
import { ro } from "../../src/i18n/ro";
import { address, everyPage, expect, langs, test } from "./support/site";

// Safari with VoiceOver drops the role of a list whose markers are hidden by list-style: none, so each says its role.
for (const { url } of everyPage) {
  test(`${url}: every list with no markers says it is a list`, async ({ page }) => {
    await page.goto(url);
    const lists = await page.locator("ul, ol").evaluateAll((all) =>
      all.map((list) => ({
        what: `${list.tagName.toLowerCase()}${list.className ? `.${list.className.split(" ")[0]}` : ""}`,
        bare: getComputedStyle(list).listStyleType === "none",
        role: list.getAttribute("role"),
      })),
    );
    const bare = lists.filter((list) => list.bare);
    // The header's two lists, the language menu's and the footer's columns are on every page, so a run that finds fewer has gone wrong.
    expect(bare.length).toBeGreaterThanOrEqual(5);
    expect(bare.filter((list) => list.role !== "list").map((list) => list.what)).toEqual([]);
  });
}

for (const lang of langs) {
  const how = { en, ro }[lang].home;

  test(`${address(lang, "/")}: how to play's three steps are a list, and a screen reader does not read their numbers`, async ({ page }) => {
    await page.goto(address(lang, "/"));
    const steps = page.getByRole("region", { name: how.howTitle }).getByRole("list");
    await expect(steps).toHaveCount(1);
    await expect(steps.getByRole("listitem")).toHaveCount(3);
    const numbers = page.locator(".how .number");
    await expect(numbers).toHaveText(["1", "2", "3"]);
    for (let index = 0; index < 3; index += 1) {
      await expect(numbers.nth(index)).toHaveAttribute("aria-hidden", "true");
    }
    // What a screen reader is given of the list: each step's title and text, and no number.
    const tree = await steps.ariaSnapshot();
    expect(tree).toContain(`heading "${how.steps.bid.title}"`);
    expect(tree).not.toMatch(/^\s*- text: "?[123]"?\s*$/m);
    expect(tree).not.toContain(`1 ${how.steps.bid.title}`);
  });
}
