// Every address outside the site, in one place.
const github = "https://github.com/conectionist";

export const links = {
  game: "https://whist.akdscloud.eu",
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
  issues: `${github}/romanian_whist_desktop/issues`,
} as const;
