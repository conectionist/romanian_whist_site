import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { computerPlayers } from "../../src/data/computer-players";
import { links } from "../../src/data/links";
import { repos } from "../../src/data/repos";
import { en } from "../../src/i18n/en";
import { ro } from "../../src/i18n/ro";

type Tree = string | Tree[] | { [key: string]: Tree };

function leaves(tree: Tree): string[] {
  if (typeof tree === "string") {
    return [tree];
  }
  return (Array.isArray(tree) ? tree : Object.values(tree)).flatMap(leaves);
}

const canvas = readFileSync(new URL("../../docs/site-mockup/canvas/About.dc.html", import.meta.url), "utf8");
const dictionaries = { en: en.about, ro: ro.about } as const;

describe("About's text", () => {
  // The design's wording is the owner's: a text that differs from it by a character is a change to ask about.
  it.each(["en", "ro"] as const)("%s is the design's, character for character, outside the credits", (lang) => {
    const texts = Object.entries(dictionaries[lang])
      .filter(([key]) => key !== "credits")
      .flatMap(([, value]) => leaves(value as Tree));
    expect(texts.length).toBeGreaterThan(50);
    for (const text of texts) {
      expect(canvas, text).toContain(text);
    }
  });

  it("has the credits in both languages, with Google's sentence in English on both pages", () => {
    expect(en.about.credits.title).toBe("Credits");
    expect(ro.about.credits.title).toBe("Mulțumiri");
    expect(ro.about.credits.android.label).not.toBe(en.about.credits.android.label);
    expect(ro.about.credits.android.before).toBe(en.about.credits.android.before);
    expect(ro.about.credits.android.link).toBe(en.about.credits.android.link);
    expect(ro.about.credits.android.after).toBe(en.about.credits.android.after);
    expect(en.about.credits.android.before + en.about.credits.android.link + en.about.credits.android.after).toBe(
      "The Android robot is reproduced or modified from work created and shared by Google and used according to terms described in the Creative Commons 3.0 Attribution License.",
    );
  });

  it.each(["en", "ro"] as const)("%s names the four contents' sections and the three steps", (lang) => {
    const text = dictionaries[lang];
    expect(text.game.paragraphs).toHaveLength(3);
    expect(Object.keys(text.rules.steps)).toEqual(["deal", "bidding", "play"]);
    expect(Object.keys(text.rules.score.rows)).toEqual(["exact", "missed", "exactStreak", "missStreak"]);
    expect(text.rules.score.rows.missStreak.value).toBe("−10");
  });
});

describe("the computer players", () => {
  it("add up to nine, in seven rows", () => {
    expect(computerPlayers).toHaveLength(7);
    expect(computerPlayers.reduce((sum, row) => sum + row.players, 0)).toBe(9);
  });

  it.each(["en", "ro"] as const)("%s has a name and a description for every row, in the same order", (lang) => {
    const rows = dictionaries[lang].players.rows;
    expect(Object.keys(rows)).toEqual(computerPlayers.map((row) => row.id));
    for (const row of computerPlayers) {
      expect(rows[row.id].name.trim(), row.id).not.toBe("");
      expect(rows[row.id].how.trim(), row.id).not.toBe("");
    }
  });

  it("are robots in Romanian and computer players in English, never bots or opponents", () => {
    expect(ro.about.players.title).toBe("Nouă roboți");
    expect(en.about.players.title).toBe("Nine computer players");
    expect(leaves(en.about).join("\n")).not.toMatch(/\bbots?\b|opponents/i);
  });
});

describe("the repositories", () => {
  it("are the engine, the desktop client, the terminal, the server and the browser, in that order, and not Android", () => {
    expect(repos.map((repo) => repo.id)).toEqual(["engine", "desktop", "terminal", "server", "browser"]);
    expect(repos.map((repo) => repo.name)).toEqual(["romanian_whist_engine", "romanian_whist_desktop", "romanian_whist_terminal", "romanian_whist_server", "romanian_whist_web"]);
    expect(repos.map((repo) => repo.licence)).toEqual(["AGPL-3.0", "GPL-3.0", "GPL-3.0", "AGPL-3.0", "AGPL-3.0"]);
  });

  it.each(["en", "ro"] as const)("%s has a name and a description for each, and each has its address in links.ts", (lang) => {
    for (const repo of repos) {
      expect(dictionaries[lang].source.repos[repo.id].name.trim(), repo.id).not.toBe("");
      expect(dictionaries[lang].source.repos[repo.id].text.trim(), repo.id).not.toBe("");
      expect(Object.values(links.repos), repo.id).toContain(repo.url);
      expect(repo.url.endsWith(`/${repo.name}`), repo.id).toBe(true);
    }
    expect(Object.keys(dictionaries[lang].source.repos)).toEqual(repos.map((repo) => repo.id));
  });
});

describe("the addresses About links to", () => {
  it("are the engine's rules and three credits, all https", () => {
    expect(links.rules).toBe("https://github.com/conectionist/romanian_whist_engine/blob/master/docs/RULES.md");
    expect(Object.keys(links.credits)).toEqual(["cards", "fonts", "android"]);
    for (const address of [links.rules, ...Object.values(links.credits)]) {
      expect(address.startsWith("https://"), address).toBe(true);
    }
  });
});
