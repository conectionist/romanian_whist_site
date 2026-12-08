// Every address outside the site, in one place.
const github = "https://github.com/conectionist";

export const links = {
  // The game is another origin, which the site cannot hand its language to, so each address names the page's own.
  game: {
    ro: "https://online.ewhist.ro/?lang=ro",
    en: "https://online.ewhist.ro/?lang=en",
  },
  repos: {
    engine: `${github}/romanian_whist_engine`,
    desktop: `${github}/romanian_whist_desktop`,
    terminal: `${github}/romanian_whist_terminal`,
    browser: `${github}/romanian_whist_web`,
    server: `${github}/romanian_whist_server`,
  },
  // The pages of every release of a client, for the older ones and for a file the latest has none of.
  releases: {
    desktop: `${github}/romanian_whist_desktop/releases`,
    terminal: `${github}/romanian_whist_terminal/releases`,
  },
  // The text of each licence the repositories are under, for the structured data: no page links to them.
  licences: {
    "GPL-3.0": "https://www.gnu.org/licenses/gpl-3.0.html",
    "AGPL-3.0": "https://www.gnu.org/licenses/agpl-3.0.html",
  },
  issues: `${github}/romanian_whist_desktop/issues`,
  // The rules the About page summarises, in English only.
  rules: `${github}/romanian_whist_engine/blob/master/docs/RULES.md`,
  // What About's credits link to: the card art, the fonts' licence and the Android robot's.
  credits: {
    cards: "https://opengameart.org/content/playing-cards-vector-png",
    fonts: "https://openfontlicense.org/",
    android: "https://creativecommons.org/licenses/by/3.0/",
  },
} as const;
