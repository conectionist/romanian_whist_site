// The five repositories of About's open source section, in the order of the design. Android has
// no card: its repository is private. Each card's name and description are in the dictionaries,
// under `about.source.repos`, by id.
import type { Dictionary } from "../i18n/en";
import { links } from "./links";

export type RepoId = keyof Dictionary["about"]["source"]["repos"];

export interface Repo {
  id: RepoId;
  /** The repository's name on GitHub. */
  name: string;
  licence: keyof typeof links.licences;
  url: string;
}

export const repos: readonly Repo[] = [
  { id: "engine", name: "romanian_whist_engine", licence: "AGPL-3.0", url: links.repos.engine },
  { id: "desktop", name: "romanian_whist_desktop", licence: "GPL-3.0", url: links.repos.desktop },
  { id: "terminal", name: "romanian_whist_terminal", licence: "GPL-3.0", url: links.repos.terminal },
  { id: "server", name: "romanian_whist_server", licence: "AGPL-3.0", url: links.repos.server },
  { id: "browser", name: "romanian_whist_web", licence: "AGPL-3.0", url: links.repos.browser },
];
