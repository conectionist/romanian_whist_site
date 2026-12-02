import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { computerPlayers, inTwoLines } from "../../src/data/computer-players";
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

type Lang = keyof typeof dictionaries;
type About = typeof en.about;

/** The string literal that begins at `at`, with its escapes read, and where it ends. */
function literalAt(source: string, at: number): { value: string; end: number } {
  const quote = source[at];
  let value = "";
  for (let index = at + 1; index < source.length; index += 1) {
    if (source[index] === quote) {
      return { value, end: index + 1 };
    }
    if (source[index] === "\\") {
      const escaped = source[index + 1];
      if (!["\\", "'", '"'].includes(escaped)) {
        throw new Error(`the canvas has the escape \\${escaped}, which this test does not read`);
      }
      value += escaped;
      index += 1;
    } else {
      value += source[index];
    }
  }
  throw new Error(`a string that begins at ${at} of the canvas is not closed`);
}

/** The strings of an array literal, from just after its bracket to its closing one. */
function arrayAt(source: string, from: number): string[] {
  const found: string[] = [];
  for (let index = from; index < source.length; index += 1) {
    if (source[index] === "'" || source[index] === '"') {
      const { value, end } = literalAt(source, index);
      found.push(value);
      index = end - 1;
    } else if (source[index] === "]") {
      return found;
    }
  }
  throw new Error("an array of the canvas is not closed");
}

/** Every `key: 'literal'` of a piece of the canvas's script, in order. */
function pairs(source: string): [string, string][] {
  return [...source.matchAll(/([A-Za-z_]\w*)\s*:\s*(?=['"])/g)].map((match) => [match[1], literalAt(source, match.index + match[0].length).value]);
}

/** The arrays that follow `key: [` in a piece of the canvas's script, in order. */
function arrays(source: string, key: string): string[][] {
  return [...source.matchAll(new RegExp(`\\b${key}: \\[`, "g"))].map((match) => arrayAt(source, match.index + match[0].length));
}

const script = canvas.slice(canvas.indexOf('<script type="text/x-dc"'));
const textsOfScript = script.slice(script.indexOf("texts(lang) {"), script.indexOf("renderVals() {"));
// The Romanian block comes first, inside `if (lang === 'ro')`, and then the English one.
const blocks = [...textsOfScript.matchAll(/return \{([\s\S]*?)\n\s*\};/g)].map((match) => match[1]);
const listOf = (name: string) => {
  const start = script.indexOf(`const ${name} = [`);
  return script.slice(start, script.indexOf("\n];", start));
};

/** What the design says in a language: its `texts()`, its computer players and its repositories. */
function designIn(lang: Lang) {
  const own = new Map<string, string>();
  for (const [key, value] of pairs(blocks[lang === "ro" ? 0 : 1])) {
    expect(own.has(key), `${lang}: ${key} is in the design twice`).toBe(false);
    own.set(key, value);
  }
  const players = arrays(listOf("opp"), lang);
  const places = listOf("repos");
  return {
    texts: own,
    players,
    repos: arrays(places, lang),
    repoNames: pairs(places).filter(([key]) => key === "repo").map(([, value]) => value),
    licences: pairs(places).filter(([key]) => key === "licence").map(([, value]) => value),
  };
}

/** Each of the design's `texts()` strings, and where the dictionaries keep it. */
const homes: Record<string, (about: About) => string> = {
  title: (about) => about.title,
  subtitle: (about) => about.subtitle,
  tocLabel: (about) => about.tocLabel,
  gameTitle: (about) => about.game.title,
  game1: (about) => about.game.paragraphs[0],
  game2: (about) => about.game.paragraphs[1],
  game3: (about) => about.game.paragraphs[2],
  foreheadAlt: (about) => about.game.alt,
  foreheadCaption: (about) => about.game.caption,
  rulesTitle: (about) => about.rules.title,
  r1Title: (about) => about.rules.steps.deal.title,
  r1Text: (about) => about.rules.steps.deal.text,
  r2Title: (about) => about.rules.steps.bidding.title,
  r2Text: (about) => about.rules.steps.bidding.text,
  r3Title: (about) => about.rules.steps.play.title,
  r3Text: (about) => about.rules.steps.play.text,
  scoreCaption: (about) => about.rules.score.caption,
  sc1: (about) => about.rules.score.rows.exact.label,
  sc1v: (about) => about.rules.score.rows.exact.value,
  sc2: (about) => about.rules.score.rows.missed.label,
  sc2v: (about) => about.rules.score.rows.missed.value,
  sc3: (about) => about.rules.score.rows.exactStreak.label,
  sc3v: (about) => about.rules.score.rows.exactStreak.value,
  sc4: (about) => about.rules.score.rows.missStreak.label,
  // The one string that is in the design's markup and not in texts(): the same in both languages.
  sc4v: (about) => about.rules.score.rows.missStreak.value,
  scoreNote: (about) => about.rules.score.note,
  detailA: (about) => about.rules.detail.before,
  detailLink: (about) => about.rules.detail.link,
  detailB: (about) => about.rules.detail.after,
  oppToc: (about) => about.players.toc,
  oppTitle: (about) => about.players.title,
  oppSub: (about) => about.players.subtitle,
  oppCol: (about) => about.players.columns.name,
  howCol: (about) => about.players.columns.how,
  srcTitle: (about) => about.source.title,
  srcSub: (about) => about.source.subtitle,
};

describe("About's text", () => {
  it("is read out of the design's file as two blocks, two lists of seven and five, and one string of the markup", () => {
    expect(blocks).toHaveLength(2);
    expect(textsOfScript.indexOf("if (lang === 'ro')")).toBeLessThan(textsOfScript.indexOf(blocks[0]));
    expect(canvas).toContain(">−10</td>");
    for (const lang of ["en", "ro"] as const) {
      const design = designIn(lang);
      expect(design.texts.size, lang).toBe(Object.keys(homes).length - 1);
      expect(design.players, lang).toHaveLength(7);
      expect(design.repos, lang).toHaveLength(5);
      expect(design.repoNames, lang).toHaveLength(5);
      expect(design.licences, lang).toHaveLength(5);
    }
  });

  // The design's wording is the owner's: a text that differs from it by a character, is in another key or is in the
  // other language is a change to ask about. Every string of the design is used, and every string of the dictionaries is its.
  it.each(["en", "ro"] as const)("%s is the design's, character for character, in the same places, outside the credits", (lang) => {
    const about = dictionaries[lang];
    const design = designIn(lang);
    // The score's last value is in the markup, and is the same in both languages.
    const fromTheDesign = new Map([...design.texts, ["sc4v", "−10"]]);

    expect([...fromTheDesign.keys()].sort(), "a string of the design that the dictionary does not use").toEqual(Object.keys(homes).sort());
    for (const [key, text] of fromTheDesign) {
      expect(homes[key](about), key).toBe(text);
    }

    expect(computerPlayers).toHaveLength(design.players.length);
    for (const [index, player] of computerPlayers.entries()) {
      expect([about.players.rows[player.id].name, about.players.rows[player.id].how], `computer player ${index + 1}`).toEqual(design.players[index]);
    }
    expect(repos).toHaveLength(design.repos.length);
    for (const [index, repo] of repos.entries()) {
      expect([about.source.repos[repo.id].name, about.source.repos[repo.id].text], `repository ${index + 1}`).toEqual(design.repos[index]);
      expect([repo.name, repo.licence], `repository ${index + 1}`).toEqual([design.repoNames[index], design.licences[index]]);
    }

    // Nothing of the dictionary is left over: every text outside the credits was compared above.
    const compared = [...Object.values(homes).map((home) => home(about)), ...design.players.flat(), ...design.repos.flat()];
    const outsideTheCredits = Object.entries(about)
      .filter(([key]) => key !== "credits")
      .flatMap(([, value]) => leaves(value as Tree));
    expect(outsideTheCredits.sort()).toEqual(compared.sort());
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

  it("have one row whose name is drawn in two lines where the table is tight: the grouped one, with a first word to break after", () => {
    expect(computerPlayers.filter((row) => row.nameInTwoLines).map((row) => row.id)).toEqual(["reckonerOthers"]);
    for (const [lang, family] of [
      ["en", "Reckoner"],
      ["ro", "Socotitor"],
    ] as const) {
      const name = dictionaries[lang].players.rows.reckonerOthers.name;
      expect(name.slice(0, name.indexOf(" ")), lang).toBe(family);
      expect(name.slice(name.indexOf(" ") + 1).trim(), lang).not.toBe("");
    }
  });

  it("split a name after its first word, and a name of one word is not split", () => {
    expect(inTwoLines("Reckoner Beta, Gamma, Delta")).toEqual(["Reckoner", "Beta, Gamma, Delta"]);
    expect(inTwoLines("Socotitor Alfa")).toEqual(["Socotitor", "Alfa"]);
    expect(inTwoLines("Socotitor")).toBeNull();
    expect(inTwoLines("")).toBeNull();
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
