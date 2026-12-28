# Romanian Whist website: implementation plan

> **Status: every phase is complete, and the site is live at `https://ewhist.ro/` as version
> 1.0.0, since 2026-12-08.** Phase 0, the mock-up and this plan, is complete (2026-11-26, PR #1,
> merged into `master`). Phase 1, the base, is complete (2026-11-30, PR #3, merged into the feature
> branch, `site/v1`): the project, the look, the header and footer, both languages and the
> language choice, the tests, Docker and CI. Phase 2, Home, is complete (2026-12-01, PR #4).
> Phase 3, Downloads and the release data, is complete (2026-12-01, PR #5). Phase 4, Screenshots,
> is complete (2026-12-02, PR #7). Phase 5, About, is complete (2026-12-02, PR #9). Phase 6, the
> finish, is complete (2026-12-07, PR #12). Phase 7, the release, is complete (2026-12-09, PR #16
> and the pull requests around it): the site is served from the owner's server, GitHub Pages is
> not used, and the language is not picked by IP address (decided by the owner, 2026-12-08: D2, D3
> and D5). The game is at `online.ewhist.ro` (D25). The feature branch is merged, and work now goes
> on a branch off `master` ([§15.1](#151-branches-and-tags)). The owner has settled the decisions
> marked "decided" in [§17](#17-decisions-with-defaults); the plan assumes the defaults of the
> others.
>
> **What the finished phases left open is in one list, [§19](#19-left-to-do).** Read it before
> starting any work.

This plan is for whoever builds the website: the owner, or an agent picking the work up cold. It
says what to build, where each part of it comes from, in what order, and how to tell each phase is
done. When a phase is finished, its outcome is written under it, as the other repositories' plans
do.

**Read first, in this order**

1. This file, once, top to bottom.
2. The mock-up, [`docs/site-mockup/`](site-mockup/README.md): its README, then every picture in
   `screenshots/`, then `en/index.html` in a browser. **The mock-up is the target for how the site
   looks and what each page says.** The owner approved it on 2026-11-26.
3. The README of each client, because the site describes them: `romanian_whist_desktop` (features,
   the computer players, the download table, credits), `romanian_whist_terminal` (its screens) and
   `romanian_whist_web` (what the browser client does). The site's facts come from there.

---

## Contents

1. [Summary](#1-summary)
2. [The mock-up is the target](#2-the-mock-up-is-the-target)
3. [Technology](#3-technology)
4. [Code layout](#4-code-layout)
5. [The look: tokens and parts](#5-the-look-tokens-and-parts)
6. [The pages](#6-the-pages)
7. [Languages](#7-languages)
8. [Release data](#8-release-data)
9. [Assets](#9-assets)
10. [Accessibility, phones and motion](#10-accessibility-phones-and-motion)
11. [Search engines, sharing and speed](#11-search-engines-sharing-and-speed)
12. [Security and privacy](#12-security-and-privacy)
13. [Testing](#13-testing)
14. [Building, running and deploying](#14-building-running-and-deploying)
15. [Phases](#15-phases)
16. [Risks](#16-risks)
17. [Decisions, with defaults](#17-decisions-with-defaults)
18. [References](#18-references)
19. [Left to do](#19-left-to-do)

---

## 1. Summary

The website introduces Romanian Whist and sends people to it: to play online, to download a client,
to see what it looks like and to learn the rules. It has four pages, each in Romanian and English.
**Romanian is the default language**, because the game is mostly played by Romanians: it is at the
root, and English is under `/en/` (D4). The slugs are English words in both languages.

| Page | Romanian | English | What it is for |
|---|---|---|---|
| Home | `/` | `/en/` | What the game is, how to play in three steps, where to get it |
| Downloads | `/downloads/` | `/en/downloads/` | The desktop and terminal clients for Windows, Linux and macOS, the browser client, Android to come |
| Screenshots | `/screenshots/` | `/en/screenshots/` | Real screenshots of every client, filtered by client, with a viewer |
| About | `/about/` | `/en/about/` | The rules and scoring, the nine computer players, the open-source repositories, credits |

Plus a 404 page in each language.

**The visitor's location picks the language** on the first page of a visit: a visitor from Romania
or the Republic of Moldova gets Romanian, one from anywhere else gets English, and a language picked
in the menu always wins ([§7.3](#73-picking-the-language-by-location), D5).

**It is a static site, with no backend of its own.** The pages are the same for every visitor, and
the site stores nothing about them. The one piece of data that changes, the latest release of each
client, is read from GitHub's API when the site is built ([§8](#8-release-data)). The game's server
stays the only application backend, and the site only links to it: **Play Online** goes to
`https://online.ewhist.ro`, asking for the page's language (D25). The site's own Caddy keeps no
access log; on the owner's server the game's Caddy, in front of it, keeps one
([§12](#12-security-and-privacy)).

It is built with **Astro**, as static HTML, CSS and a few small scripts, in TypeScript, with no UI
framework ([§3](#3-technology)). **It runs in Docker:** an image of Caddy serving the built pages,
started with Docker Compose, which is how it is deployed on the owner's VPS, beside the game's
server, at `ewhist.ro`; the dev server runs in Docker too ([§14.3](#143-docker),
[§14.4](#144-hosting), D2 and D3).

**It works on phones as well as on wide windows.** The mock-up has both layouts
([§10.2](#102-phones-and-narrow-windows)).

**The game's name** is Romanian Whist in English and Whist in Romanian (D6).

---

## 2. The mock-up is the target

The mock-up decides how the site looks and what it says: colours, type, spacing, every section and
its order, and the copy in both languages. When the code and the mock-up differ, the mock-up wins,
unless the difference is one listed below, the browser forces it, or the owner accepts it.

Its pieces, in [`docs/site-mockup/`](site-mockup/README.md):

- **`screenshots/`**: what each page must look like at 1440 px and on a 390 px phone, in each
  language, and the moments that need a click (the menus open, the viewer open, Linux or macOS
  picked). Every visual phase ends with the site's pictures beside these
  ([§13.5](#135-comparing-with-the-mock-up)).
- **`canvas/*.dc.html`**: the exact values. Each element's inline style is the specification: its
  colours, sizes, gaps, radii and shadows. Each file's `texts(lang)` is the copy in both languages,
  and its `renderVals()` holds the lists (screenshots, computer players, repositories).
- **`en/`, `ro/`**: the same pages as static HTML, to open in a browser and inspect. The folders keep
  these names; the site's own addresses are `/` for Romanian and `/en/` for English.

The canvas files are a specification, not code to keep. Their inline styles become component CSS
built on the tokens of [§5](#5-the-look-tokens-and-parts), and their script becomes Astro
components and data files.

### 2.1 Where the site departs from the mock-up, on purpose

| # | In the mock-up | In the site | Why |
|---|---|---|---|
| M1 | The language is a setting kept in the browser; the page redraws itself | Each language is its own set of pages, `/` (Romanian) and `/en/` (English); the language menu links to the same page in the other language | Search engines index both, a link opens in its language (unless the first-visit choice of [§7.3](#73-picking-the-language-by-location) moves it), and it works without JavaScript ([§7](#7-languages)) |
| M2 | Fonts from Google Fonts | Fonts served by the site itself | No request to a third party, which matters for privacy in the EU, and the content-security-policy can stay `'self'` ([§12](#12-security-and-privacy)) |
| M3 | Download buttons go to the releases page | Each goes straight to the file of the latest release, with its size | Read from GitHub when the site is built ([§8](#8-release-data)) |
| M4 | The version and date in each card are typed in | They come from the release data | The same |
| M5 | The OS switches start on Windows | They start on Linux for a Linux visitor, else on Windows, and never on macOS | D8 |
| M6 | Two animated GIFs, one of them 5 MB | Short muted looping videos with a still poster, a visible pause button on each, and paused from the start for people who ask for less motion | Size, and [§9.3](#93-the-clips) and [§10.4](#104-motion) |
| M7 | No 404 page, no credits | A 404 page in each language; a short Credits section at the end of About | Needed by a real site; the card art, the fonts and the Android robot ask for credit (D14) |
| M8 | Thumbnails open a viewer drawn with a fixed `div` | The viewer is a native `<dialog>`; each thumbnail is also a link to the full picture | Focus, Escape and the screen reader come with `<dialog>`, and without JavaScript the link still works ([§6.4](#64-screenshots)) |
| M9 | The phone menu is a `div` toggled by the page's state | A disclosure button with `aria-expanded` and `aria-controls`; without JavaScript, a `<details>` | It works for the keyboard and screen readers, and with JavaScript off ([§6.1](#61-on-every-page)) |
| M10 | No SHA-256 line | A small "SHA-256" line under File on each download card, copied from GitHub's digest | For people who check what they downloaded (D18, [§6.3](#63-downloads)) |
| M11 | The footer ends with the © line and the licences | The footer also shows the site's version, with the build's short commit in its `title` | So a page can be traced to its build ([§14.2](#142-versions-tags-and-the-changelog)) |
| M12 | No skip link | A skip link to `main`, the first thing the keyboard reaches | Keyboard users shouldn't tab through the header on every page ([§10.1](#101-accessible-as-built)) |
| M13 | No focus ring | A 2 px `--focus` ring with an offset on every interactive element | A keyboard user must always see where they are; the colour is `--focus` ([§5.1](#51-colours)) |
| M14 | The footer's links and the links inside sentences are about 22 px tall | Every target is at least 44 px high: the footer's links get padding, and a link in a sentence gets padding with an equal negative margin, so the text stays where the mock-up has it | Touch and pointer accuracy ([§10.1](#101-accessible-as-built)) |
| M15 | `--ink-faint` is `#a9b5a6` | `#b1bdae` | The felt behind text is lighter than `--felt`, and `#a9b5a6` is 4.35:1 on it, under 4.5:1 ([§5.1](#51-colours)) |
| M16 | The canvas opens in Romanian; the language is a setting the visitor changes | On the first page of a visit, a visitor from outside Romania and Moldova who lands on a Romanian page is sent to its English twin, and one from Romania or Moldova who lands on an English page to its Romanian twin; a language picked in the menu always wins | The owner's wish: the game is mostly played by Romanians, and the rest should read English ([§7.3](#73-picking-the-language-by-location), D5) |
| M17 | The gold headings' gradient ends in `#b98a33` | It ends in `#d6ab52` | On the lighter felt behind the page titles the mock-up's foot is 2.2:1, and large text needs 3:1; `#d6ab52` is 3.17:1 there ([§5.1](#51-colours)) |
| M18 | The felt's glow is an ellipse with radii of 70% of the page's width and 55% of its height, centred 12% (Home) or 8% (the other pages) from the top | The glow's radii are 70% of the width and 600 px, and it is centred 100 px from the top, 70% across on Home and 50% across on the other pages; it fades to nothing at 70% of its radii, 420 px from its centre. Its colours and alphas are the mock-up's, and the text tokens keep their values | A share of a tall phone page's height puts the glow behind the hero's text, where the text tokens measured under 4.5:1 ([§5.1](#51-colours), [§5.4](#54-the-felt)) |
| M19 | The Desktop card's Linux button is one button, for the tarball | It is a split button: the button downloads the AppImage, and an arrow at its end opens a list of the AppImage, then the tarball | The mock-up was drawn when the desktop client had only the tarball. Since v2.3.0 it also has an AppImage, which its README lists first (D24, [§6.3](#63-downloads)) |
| M20 | The Romanian page's desktop clip is the English gameplay GIF, as the English page's is | It is the desktop client's own Romanian one, `docs/readme/ro/gameplay.gif` ("Bidding and playing two tricks in Romanian", 17.83 s since the client retook it: M25). The caption was the mock-up's until then | Decided by the owner, 2026-12-01: the client has a Romanian recording, and the Romanian page should show the game in Romanian ([§9.3](#93-the-clips)) |
| M21 | The filters' count is drawn at 75% of its filter's colour | It is drawn at 80% | At 75% the inactive count measured 4.43:1 at 768 px and 4.48:1 at 390 px on the felt behind the filters, under 4.5:1; at 80% it is 4.81:1 at its lowest ([§5.1](#51-colours)) |
| M22 | The computer players' table is 620 px wide at least, with a 240 px first column, and scrolls sideways in its box on a phone; its two columns have no line between them | Where the box is narrower than 620 px, the first column is as wide as its longest text, the grouped row's name is on two lines, and the table fits without scrolling; a thin line parts the two columns at every width; the box still scrolls when the text is enlarged | Decided by the owner, 2026-12-02, after trying the page on a phone: a phone should not need a sideways scroll ([§6.5](#65-about), [§10.2](#102-phones-and-narrow-windows)) |
| M23 | Every link opens in the same tab | Every link that leaves the site opens in a new tab, Play Online included, and says so to a screen reader with a phrase hidden from sight; a link that downloads a file does not | Decided by the owner, 2026-12-02: a visitor expects a link to another site not to take the page away ([§12](#12-security-and-privacy), [§10.1](#101-accessible-as-built)) |
| M24 | In the viewer, the picture's alternative text is its caption, which is also written under it | The viewer's picture has an empty alternative text, and the caption under it is its text | The caption is in a live region, so a screen reader would say it twice; the tiles already do it this way, with an empty `alt` and the caption as text ([§6.4](#64-screenshots), [§10.1](#101-accessible-as-built)) |
| M25 | The desktop client's pictures and clips are the ones of its README of 2026-10-27, 1920 by 1043 px, with the menu bar of before its v2.3.0 | They are the ones the client retook on 2026-12-07, 1920 by 1080 px, and its two clips are shorter. Two captions follow what the new pictures show: Round history, and the desktop clip | The client changed, and the site shows it as it is. Where a picture sets a box's height, the box is a little taller than the mock-up's. The mock-up keeps its pictures |

Anything else the build wants to change is asked of the owner first, with the mock-up's picture and
the proposed one side by side.

---

## 3. Technology

| Part | Choice | Notes |
|---|---|---|
| Site generator | **Astro 7**, static output | Pages are `.astro` components rendered to HTML at build time. No server, no adapter |
| Language | **TypeScript**, strict | `tsconfig` as strict as the browser client's: `strict`, `noUnusedLocals`, `noUnusedParameters`, `noFallthroughCasesInSwitch` |
| Styles | **Plain CSS** with custom properties | `src/styles/tokens.css` and component-scoped `<style>`, built into files (`build.inlineStylesheets: 'never'`, and `vite.build.assetsInlineLimit: 0`). No Tailwind: the design is small and consistent, and its tokens are few |
| Scripts | **Plain TypeScript**, every script an external file | For the language choice and menu, the OS switches, the screenshot filters and the viewer. No inline script (`vite.build.assetsInlineLimit: 0`), so one `'self'` policy fits ([§12](#12-security-and-privacy)). No React, Vue or Svelte |
| Images | Astro's image pipeline (`astro:assets`, with `sharp`) | Responsive WebP/AVIF at several widths, lazy below the fold |
| Fonts | `@fontsource/*` packages | Self-hosted WOFF2, Latin and Latin Extended (Romanian's ă â î ș ț) |
| Sitemap | `@astrojs/sitemap` | With the `hreflang` pairs |
| Type checks | `@astrojs/check` | Checks `.astro` files as `tsc` checks `.ts` |
| Unit tests | **Vitest** | The small logic: release data, OS detection, the language choice, the dictionaries |
| Browser tests | **Playwright**, Chromium | End to end, the language landing by time zone, accessibility (with `@axe-core/playwright`) and the screenshots for comparison |
| Node | 26, the latest, in CI and the Docker image; 22.23.4 at least locally | Astro 7's floor is 22.23.4 |
| Container | Docker, Docker Compose; Caddy serves the pages | [§14.3](#143-docker) |

### 3.1 Always the latest versions

**Every framework, library, tool, GitHub Action and Docker image is at its latest release**, unless
there is a good reason not to, and the reason is written in the table below. Each phase starts by
checking (`npm outdated`, the actions' and the images' latest tags) and updating, in a commit of its
own, before its work. Dependabot proposes updates between phases, monthly, as pull requests against
`master` ([§14.6](#146-ci-and-automation)); the phase's own check is still the one that
decides, since it also settles the exceptions below. Versions are pinned exactly in
`package.json`, `package-lock.json` and the Dockerfile, so a build is the same build tomorrow. The
actions in the workflows are pinned by their major tag (`@v7`), as the sibling repositories pin
theirs, so they take a publisher's fixes without a pull request for each.

The latest on 2026-12-08:

| What | Version |
|---|---|
| `astro` | 7.4.14 |
| `@astrojs/check` | 0.9.12 |
| `@astrojs/sitemap` | 3.7.7 |
| `@playwright/test` | 1.65.2 |
| `@axe-core/playwright` | 4.14.1 |
| `vitest` | 5.1.2 |
| `sharp` | 0.35.6 |
| `vite` | 8.4.2. Astro brings it; it is named because the language script's build imports it ([§7.3](#73-picking-the-language-by-location)) |
| `@fontsource/playfair-display`, `@fontsource/cormorant-garamond`, `@fontsource/alegreya-sans` | 5.3.1 |
| `@types/node` | 26.6.11 |
| Node, in CI and the image | 26.14.0 (`node:26.14.0-trixie-slim`) |
| Caddy | 2.11.9 (`caddy:2.11.9-alpine`) |
| The actions, by major tag | `actions/checkout@v7`, `actions/setup-node@v7`, `actions/upload-artifact@v7`, `docker/setup-buildx-action@v4`, `docker/build-push-action@v7`, `docker/metadata-action@v6`, `docker/login-action@v4` |

**The exceptions, and why:**

| What | Held at | Instead of | Why | Until |
|---|---|---|---|---|
| TypeScript | 6.0.3 | 7.0.2 | `@astrojs/check`, the only checker of `.astro` files, asks for TypeScript 5 or 6, in its latest and in its beta; npm refuses to install it beside 7. Dependabot ignores TypeScript 7 while this stands ([§14.6](#146-ci-and-automation)) | A release of `@astrojs/check` that accepts 7 |

**The overrides.** `package.json` overrides `css-select`, `css-what` and `domutils`, under the svgo
that Astro brings, to 7.0.0, 8.1.0 and 4.1.2: the versions svgo asks for have advisories, which fail
CI's `npm audit`. They go once svgo itself asks for versions without the advisories.

**Check Astro's own documentation in phase 1** before relying on a feature by name. This plan names
what is needed (i18n routing with Romanian unprefixed, the image pipeline, stylesheets and scripts
built as files, the sitemap), not the exact API, which moves between major versions.

---

## 4. Code layout

```
astro.config.mjs        site URL and base path (from SITE_URL, BASE_PATH: §14.1), i18n (ro default
                        and unprefixed, en), integrations,
                        build.inlineStylesheets: 'never',
                        vite.build.assetsInlineLimit: 0
package.json            scripts, exact versions, "version"
package-lock.json
tsconfig.json
Dockerfile              the build (capped, under nice), then Caddy serving dist/ (§14.3)
.dockerignore
compose.yaml            the site from this checkout, and the dev server, on this machine
deploy/
  Caddyfile             the site's headers, caching and 404 pages
  docker-compose.yml    the published image, behind the server's own Caddy, for the VPS
  .env.example
  examples/ewhist.caddy the lines that Caddy needs in its block for the site (§14.3)
CHANGELOG.md            from 1.0.0
public/                 copied as is: favicon set, the sharing pictures (og/)
src/
  i18n/
    en.ts               the English text: the source, and the shape ro.ts must match
    ro.ts               the Romanian text, the default
    index.ts            Lang ('ro' | 'en'), t(lang), localizedPath(), otherLang()
  data/
    release-fetch.ts    asks GitHub for a client's latest release and keeps what the site uses (§8)
    releases.ts         the build's release data: the files of each system, or the fallback (§8)
    releases.fallback.json  the last good answer, for a build that can't reach GitHub
    screenshots.ts      the 18 screenshots (file, client, caption key) and the clips; only pages and
                        components import it, never a script (§6.4)
    computer-players.ts the nine computer players
    repos.ts            the five repositories and their licences
    links.ts            the game's address, GitHub URLs, in one place
    csp.ts              the content-security-policy, as Caddy's header and as the pages' <meta> (§12)
    structured-data.ts  what Home says of the game to a search engine (§11)
  assets/               processed by the image pipeline (§9)
    cards/  screenshots/  textures/  video/
  styles/
    tokens.css          §5's tokens
    global.css          reset, body, felt background, focus ring, skip link
  components/
    Header.astro  Footer.astro  LanguageMenu.astro  SkipLink.astro
    Button.astro  Ornament.astro  Icon.astro  Panel.astro  SectionTitle.astro
    CardFan.astro  FeatureList.astro  HowToPlay.astro  PlatformBand.astro
    DownloadCard.astro  OsSwitch.astro  ReleaseFacts.astro  SplitButton.astro  MottoBand.astro
    ScreenshotGrid.astro  ScreenshotViewer.astro  Clip.astro
    RulesSteps.astro  ScoreTable.astro  PlayerTable.astro  RepoList.astro  Credits.astro
  layouts/
    Base.astro          <html lang>, <head> (title, description, canonical, hreflang, OG,
                        the language script), header, footer
  views/                one per page, taking lang: the page's body
    Home.astro  Downloads.astro  Screenshots.astro  About.astro  NotFound.astro
  pages/                thin routes: each renders its view with a language
    index.astro  downloads.astro  screenshots.astro  about.astro  404.astro      Romanian, at the root
    en/index.astro  en/downloads.astro  en/screenshots.astro  en/about.astro  en/404.astro   English
    robots.txt.ts         robots.txt, with the sitemap's whole address (§11)
  og/                   the two pages the sharing pictures are taken from; only the dev server
                        has them, through integrations/og-card.mjs (§9.4)
  scripts/              the client-side TypeScript; each one is built into a file, never inlined
    language.ts           the menu: keeps the visitor's pick (§7.1)
    language-choice.ts    the pure decision of §7.3, unit-tested
    language-redirect.ts  reads the browser and applies the decision; built as a classic
                          blocking script, an IIFE (§7.3)
    os-switch.ts  screenshot-filter.ts  screenshot-viewer.ts  clips.ts
    viewer-steps.ts       the viewer's pure decisions (the step that goes round, the line of
                          position, which way a swipe went), unit-tested
tests/
  unit/                 Vitest
  e2e/                  Playwright: pages, behaviour, accessibility
  look/                 Playwright: the comparison screenshots (§13.5)
tools/
  astro.mjs             runs Astro for every npm script: the build's two caps, and SITE_URL,
                        BASE_PATH and SITE_COMMIT when they are unset (§14.1)
  import_assets.py      copies the art and screenshots from the sibling repositories (§9)
  browser_shots.mjs     takes the browser client's four screenshots from its look page (§9.2)
  update_releases.mjs   refreshes releases.fallback.json (§8)
  check_downloads.mjs   checks a built Downloads page's files against GitHub (§13.3)
  make_icons.mjs        the PNG and ICO icons, from public/favicon.svg (§9.4)
  make_og.mjs           the two sharing pictures, from the pages of src/og/ (§9.4)
  make_clips.sh         the GIFs to video (§9.3)
  pair_shots.py         the site's pictures beside the mock-up's
  check_links.mjs       every internal link and anchor in dist/ resolves, in both languages;
                        no inline script or style
  check_budgets.mjs     each page's HTML, CSS and JavaScript gzipped, and each clip's size (§11)
  smoke.mjs             checks a running site: pages, 404s, headers, caching (§13.4)
docs/
  site-plan.md          this file
  site-mockup/          the mock-up
.github/
  workflows/ci.yml  workflows/refresh.yml
  dependabot.yml        on master, by its own pull request (§14.6)
CLAUDE.md  README.md  LICENSE
```

**One view per page, two thin routes.** `src/pages/downloads.astro` is three lines that render
`<Downloads lang="ro" />`, and `src/pages/en/downloads.astro` the same with `"en"`. The routes stay
obvious, and the page itself is written once. (Astro's dynamic routes could produce both from one
file; the thin routes are clearer and cost eight tiny files.)

**Every internal link goes through `localizedPath(lang, path)`**, which adds `/en` for English,
nothing for Romanian, and Astro's base path when the site is served from a sub-path
([§14.4](#144-hosting)). No `href` to a page of the site is written by hand.

---

## 5. The look: tokens and parts

Every value below is read from `docs/site-mockup/canvas/`. `src/styles/tokens.css` holds them as
custom properties, and components use the properties, never the raw values.

### 5.1 Colours

| Token | Value | Used for |
|---|---|---|
| `--felt` | `#0b2a1e` | The page's base, under the felt |
| `--felt-glow` | `rgba(46, 120, 78, 0.5)` | The radial glow at the top of Downloads, Screenshots and About |
| `--felt-glow-home` | `rgba(46, 120, 78, 0.55)` | The same glow on Home, which is a little stronger |
| `--felt-shade-top` | `#061811`, at 25% | The darkening's start, at the top of each page |
| `--felt-shade` | `rgba(5, 20, 14, 0.9)` | The darkening towards the foot |
| `--gold` | `#e2b65a` | Rules, borders, icons, the active underline |
| `--gold-text` | `#f0cd7a` | Links, the outline buttons' text, badges |
| `--gold-hover` | `#ffe3a3` | Links on hover |
| `--gold-pale` | `#f8e1a0` | Top of the gold headings' gradient, the active OS tab |
| `--gold-deep` | `#d6ab52` | Foot of the gold headings' gradient. The mock-up's `#b98a33` is too dark on the felt behind the titles (M17) |
| `--gold-warm` | `#c8963b` | Foot of the "How to play" heading's gradient, which has two stops, not three |
| `--button-top`, `--button-bottom` | `#f6da8f`, `#d4a347` | The gold button's gradient |
| `--button-ink` | `#1d1a0e` | Text on the gold button and the active filter |
| `--ink-strong` | `#f3ead6` | Headings, the logo, header links |
| `--ink` | `#e9e1cd` | Body text |
| `--ink-tagline` | `#efe4c8` | The italic taglines |
| `--ink-soft` | `#c3cdbd` | Paragraphs in panels |
| `--ink-muted` | `#b9c4b3` | Secondary lines, captions |
| `--ink-faint` | `#b1bdae` | Notes, captions, the footer's last line, things to come. The mock-up's `#a9b5a6` is too dark on the felt (M15) |
| `--ink-warm` | `#d9cfb8` | The row of clients in Home's hero |
| `--ink-motto` | `#e2d6b8` | The motto in the footer |
| `--ink-dim` | `#e3dccb` | The Android card's title, a little dimmer than the other cards' |
| `--good`, `--bad` | `#9fdcb3`, `#f2a58e` | The score table's gains and losses, the "Nothing to install" badge |
| `--panel-top`, `--panel-bottom` | `#143426`, `#081c14` | The two colours of every panel's gradient |
| `--panel` | `linear-gradient(180deg, rgba(20,52,38,0.88), rgba(8,28,20,0.94))` | Cards and panels: the two colours above at 88% and 94% |
| `--panel-border` | `rgba(226, 182, 90, 0.42)` | Their border |
| `--soon-border` | `rgba(169, 181, 166, 0.45)` | Android and other things to come, dashed or muted |
| `--header-bg`, `--footer-bg` | `rgba(5,20,14,0.72)`, `rgba(4,16,11,0.85)` | The bars |
| `--menu-bg` | `#0d2c20` | The language menu's list |
| `--menu-phone-bg` | `#08201a` | The phone menu's panel |
| `--terminal-bg` | `#161b22` | Behind the terminal screenshots |
| `--thumb-bg` | `#0a1f16` | Behind the other clients' thumbnails, which fill their box |
| `--spade-faint` | `#7fcf9a` | The large spade at Downloads' top right, at 10% opacity |
| `--android` | `#3ddc84` | The Android robot on Downloads' card. In the chips it is `--ink-faint`, muted |
| `--android-top`, `--android-bottom` | `#10281e`, `#081812` | The Android card's gradient, at 80% and 90%; the glow behind its picture is `--felt-glow`'s colour at 45% |
| `--motto-top`, `--motto-bottom` | `#18281e`, `#0a1610` | The motto band's panel on Downloads, at 90% and 95% |
| `--backdrop` | `#030c08` | The screenshot viewer's backdrop, at 90% |
| `--fan-glow` | `#f4d68c` | The glow behind Home's card fan, at 22%, fading to nothing at 65% |
| `--warn` | `#f5b971` | The macOS warning's icon; its border at 60% and its ground at 9% |
| `--warn-title`, `--warn-text` | `#f8cf9a`, `#e9dcc6` | The macOS warning's title and text |
| `--focus` | `#f8e1a0` | The focus ring, new: the mock-up draws none |

**The surfaces drawn in rgba.** The tokens above hold the colours, and each surface sets its own
alpha with `color-mix(in srgb, <token> N%, transparent)`, so there is no token per alpha:

| Surface | Made of |
|---|---|
| Home's How-to-play steps | `--panel-top` at 80% to `--panel-bottom` at 85% |
| Home's framed screenshot, Screenshots' tiles | `--panel-top` at 90% to `--panel-bottom` at 95% |
| The ground of a framed picture (About, Screenshots) | `--panel-bottom` at 90% |
| The active OS tab | `--gold` at 32% to 18% |
| The active filter | The gold button's gradient, `--button-top` to `--button-bottom`, with `--button-ink` |
| The gold button's glow and highlight | a `0 8px 22px` shadow of `--button-bottom` at 28%, and an inset `0 1px 0` of white at 55% |
| The phone in the Android card's picture | the colour of `--felt-shade` at 60% |
| Washes: notes, chips, the OS switch's and the filters' groups, the viewer's round buttons | `#000` at 15, 18, 20, 22, 25 and 28%, and 40% for the viewer's buttons |
| The disabled "Coming soon" | white at 4% |

**The felt behind the text is lighter than `--felt`.** The glow and the texture lift it. In the
mock-up's pictures it is about `rgb(25, 81, 49)` behind notes, captions and Home's row of clients,
and as light as `rgb(34, 100, 64)` at the glow's centre, behind each page's title. The contrast of
`--ink-faint` is what that changes: the mock-up's `#a9b5a6` is 7.2:1 on `--felt` but **4.35:1 on
`rgb(25, 81, 49)`**, under 4.5:1. The site's `#b1bdae` is 4.76:1 there (and 7.9:1 on `--felt`),
still below `--ink-muted`, which is 5.1:1 there. It is listed as a departure (M15). Those figures
are from the mock-up's pictures. The site's glow is smaller than the mock-up's (M18), and the tests
measure the site's own felt.

Every pair of text and background is checked for a contrast of 4.5:1 at least (3:1 for large
text), **on the felt as rendered, not on `--felt`**. axe reports text over a background image as
"incomplete", not as a violation, so the browser tests count its incomplete colour-contrast results
as failures and sample the rendered pixels behind text where axe can't
([§13.2](#132-in-the-browser-playwright)). Phase 1 measured the pixels behind each text token on
the real page. A token that fails comes to the owner with a **proposed** lighter value: nothing
changes a token without the owner (`CLAUDE.md`), and an accepted change is written as a new M-row
in [§2.1](#21-where-the-site-departs-from-the-mock-up-on-purpose); M15, M17, M18 and M21 are the ones
decided so far. **The text tokens keep the mock-up's values, and the felt's glow is smaller than the
mock-up's: M18.** The one text colour with an alpha, the filters' count, is drawn at 80% of its
filter's colour, where the mock-up has 75%: M21.

**The gold page titles' foot stop is lighter than the mock-up's** (M17, decided by the owner,
2026-11-29). The mock-up's gradient ends in `#b98a33`. Phase 1 measured the felt behind each title
on the real pages, at the mock-up's heights: its lightest pixel is `rgb(36, 103, 66)`, behind the
titles of Downloads, Screenshots and About, and on a phone behind Home's too. On it the top stop,
`--gold-pale`, is 5.3:1 and the middle, `--gold`, 3.6:1, but `#b98a33` is **2.2:1** (2.4:1 on the
median pixel), where large text needs 3:1. The site's `--gold-deep` is `#d6ab52`, the darkest gold
on the line from the foot to the middle stop that clears 3.1:1 there, with a hair of margin:
**3.17:1** on the lightest pixel and 3.5:1 on the median. The gradient keeps its three stops; its
foot is a mid gold where the mock-up's is bronze. The gold-heading check of
[§13.2](#132-in-the-browser-playwright) holds every gold title to 3:1, with no exception.
`--gold-warm` `#c8963b`, the foot of Home's "How to play" heading, sits lower on the page, on darker
felt, and is measured in phase 2.

### 5.2 Type

| Token | Font | Used for |
|---|---|---|
| `--font-display` | Playfair Display, 600 and 700 | Headings, the logo, card titles, the step numbers |
| `--font-script` | Cormorant Garamond, italic 500 and 600 | Taglines, "A seat at the table", "In motion", the motto |
| `--font-body` | Alegreya Sans, 400, 500 and 700 | Everything else; 17 px, line height 1.5 |
| `--font-mono` | `ui-monospace, Menlo, Consolas, monospace` | File names, repository names |

The sizes the mock-up uses: the home title `clamp(60px, 7.4vw, 108px)`, a page title
`clamp(48px, 6vw, 76px)`, taglines 36 px (home) and 30 px (other pages), section headings 38 to 40
px, card titles 27 px (Downloads) and 21 to 25 px elsewhere, small capitals labels 13 to 14 px with
2.5 to 4 px letter spacing. The gold headings are a vertical gradient from `--gold-pale` through
`--gold` to `--gold-deep`, clipped to the text, with a solid `--gold` fallback for browsers without
`background-clip: text`.

### 5.3 Space and shape

- **Width:** content at most 1180 px, 1280 px for the hero, the screenshot grid and the footer;
  48 px either side on a wide window, 16 px on a phone.
- **Breakpoints,** the mock-up's two: 880 px and below, the header's links fold behind the Menu
  button; 600 px and below, the phone layout ([§10.2](#102-phones-and-narrow-windows)).
- **Header:** 76 px high. **Radii:** 999 px for buttons and chips, 16 to 18 px for cards and
  panels, 12 to 14 px for notes and small cards, 10 px for pictures inside a frame.
- **Shadows:** cards `0 22px 44px rgba(0,0,0,0.35)`, the framed screenshot
  `0 28px 60px rgba(0,0,0,0.45)`, cards in the hero `drop-shadow(0 16px 22px rgba(0,0,0,0.5))`.

### 5.4 The felt

Each page's background is three layers over `--felt`: a radial glow (an ellipse with radii of 70% of
the width and 600 px, centred 100 px from the top, 70% across on Home with `--felt-glow-home` and
50% across on the other pages with `--felt-glow`, fading to nothing at 70% of its radii, 420 px
from its centre: M18), a vertical darkening, and the felt texture tiled at 420 px. It is set once,
on `body`, in `global.css`.

### 5.5 The parts every page uses

| Part | In the mock-up | Component |
|---|---|---|
| The spade logo and the ornament (line, diamond, spade, diamond, line) | The logo on every page. The ornament on Home, Downloads and the 404 pages: Screenshots and About have none | `Icon`, `Ornament` |
| The gold button and the outline button, 52 to 54 px high | Home, Downloads | `Button` with `variant` |
| The panel: gradient, gold border, radius, shadow | Everywhere | `Panel` |
| The segmented control | Downloads' OS switches | `OsSwitch` |
| The filters | Screenshots: a pill with a 30% gold border on a 25% black wash, and the gold button's gradient when pressed | In `Screenshots.astro`, with CSS of their own |
| The badge (version, "Nothing to install") | Downloads | inside `DownloadCard` |
| Stroke icons: monitor, terminal, globe, people, chip, clock, letters, download, arrows, close, shield, code | Everywhere | `Icon name="…"`, inline SVG, `aria-hidden` |
| The Android robot, a filled icon | Downloads' Android card, Home's row of clients and platforms band | `Icon name="android"`, inline SVG, `aria-hidden` ([§9.4](#94-fonts-icons-and-images-made-for-the-site)) |

---

## 6. The pages

Each subsection names the mock-up's file and pictures, the page's parts in order, where its content
comes from, and how it behaves. Text is never written in a component: it comes from the dictionary
([§7](#7-languages)).

### 6.1 On every page

**`Base.astro`** sets `<html lang>`, the `<title>` (the game's name alone on Home, else "Descărcări
· Whist", "Downloads · Romanian Whist" and the like), the description, the canonical URL, the
`hreflang` links to both languages and `x-default`, which points at the English page, the Open Graph
and Twitter tags ([§11](#11-search-engines-sharing-and-speed)), the favicon set and `theme-color`
(`#0b2a1e`). After the `hreflang` links, still in `<head>`, it loads the language script
([§7.3](#73-picking-the-language-by-location)) as a plain `<script src>`, which blocks the page's
first paint so that a visitor who is moved never sees the wrong language. Its body is a skip link,
the header, `<main>`, the footer. The 404 pages have no `hreflang` links and are `noindex`
([§6.6](#66-the-404-pages)).

**The header** (`canvas/Header.dc.html`, every picture's top; `en-language-menu.jpg`,
`en-menu-phone.jpg`):

- the spade and the game's name, Romanian Whist or Whist, a link to Home;
- Play Online (the game, which opens in a new tab as every link that leaves the site does, M23),
  Downloads, Screenshots, About; the current page's link is
  `--gold-text` with a 2 px `--gold` underline and `aria-current="page"`;
- the language menu: the globe, `RO` or `EN`, a chevron. It opens a small list, English and
  Română, each a **link to the same page in that language**, the current one marked. Without
  JavaScript it is a `<details>`/`<summary>` and still works. Picking a language keeps the pick, and
  from then on it wins over the visitor's location ([§7.3](#73-picking-the-language-by-location),
  D5);
- at 880 px and below, the four links fold behind a Menu button, which opens them as a list under
  the header, 52 px a row; on a phone the button is its icon alone, with its label for screen
  readers. It is a disclosure (`aria-expanded`, `aria-controls`), a `<details>` without JavaScript
  (M9, D13, [§10.2](#102-phones-and-narrow-windows)). The language menu stays beside it. Opening
  one closes the other. A tap or Enter on a link of an open list that opens a new tab (Play
  Online) closes the list and gives the button the focus, since the page stays; the `<details>`
  without JavaScript has no script to close it, and stays open.

**The footer** (`canvas/Footer.dc.html`): the logo, the motto ("One game. Everywhere."), one line
on the project; three columns of links: Play (Play online, Downloads, Screenshots, Rules), Source
code (Engine, Desktop, Terminal, Browser, Server) and Help (Report a problem, About); then a last
line, "© 2026" with the game's name, and the licences. The year is the build's year.

### 6.2 Home

`canvas/Main.dc.html`; `screenshots/en-home.jpg`, `ro-home.jpg` and their `-phone`.

1. **Hero.** On the left, centred: the title in gold, "Romanian / Whist" on two lines in English
   and "Whist" in Romanian, the ornament,
   the tagline, one paragraph, the two buttons (Play Online, gold, to the game; Download, outline,
   to Downloads), and the row of four clients (Desktop, Terminal, Browser, and Android (soon) with
   its robot, muted). On the right: **the card fan**, the real cards 10♠ J♦ Q♣ K♥ A♠ from left to
   right, at −30°, −15°, 0°, 15° and 30° about a point below their centre, each 200 px wide, over
   a soft gold glow. The
   fan is decoration (`aria-hidden`). On a phone it goes below the text, at 62% of its size.
2. **Four features**, divided by thin gold rules: 2 to 6 players; nine computer players; 1-8-1 /
   8-1-8 with forehead and hidden rounds; English and Romanian.
3. **A seat at the table:** one framed screenshot of the desktop client, with its caption and a
   link to Screenshots. English shows `desktop-your-turn`, Romanian `desktop-ro-bidding`.
4. **How to play:** Bid, Play, Score, three numbered panels, then a link to About's rules.
5. **The platforms band:** a heading between two rules, then four chips: Desktop, Terminal and
   Browser link to Downloads (Browser to the game), Android is dashed, with its robot muted, and not a
   link.

### 6.3 Downloads

`canvas/Downloads.dc.html`; `screenshots/en-downloads.jpg`, `ro-downloads.jpg` and their
`-phone`, `en-downloads-linux.jpg`, `en-downloads-macos.jpg`.

1. **Title and tagline,** "Play your way.", the ornament, and a large faint spade behind, top
   right, as decoration.
2. **Four cards, two by two** (one column on a phone). Desktop, Terminal and Browser each have a
   picture across their top, an icon, a title, a line, a badge, and their actions.
   - **Desktop:** the badge is the release's version and date; the OS switch (Windows, Linux,
     macOS); the gold button "Download for Windows" to the file; then **File** (its name, in mono,
     and its size) and **Start** (how to start it, per system, below). **On Linux the button is a
     split button** (M19, D24): the button downloads the AppImage, and an arrow at its end opens a
     list of the AppImage, then the tarball, each with its size.
   - **Terminal:** the same, for the terminal client.
   - **Browser:** "Nothing to install", a paragraph, and an outline button, Play now, to the game.
   - **Android:** muted, and only that it is coming: the mock-up's picture of a phone holding two
     cards, the Android robot in green (`--android`), the title "Android", and a disabled "Coming
     soon" (a `<span>`, not a button). No description, no badge and no link anywhere on the site:
     the Android app's repository is private, with no app yet.
3. **Two notes:** the builds are unsigned and need nothing installed; older versions and the source
   on GitHub, with links to both releases pages.
4. **The motto band:** two cards (A♠, A♥) and "One game. Everywhere."

**macOS is experimental** (D17, `en-downloads-macos.jpg`). Neither client's macOS build is signed
by Apple, and each runs only on a Mac with Apple Silicon and macOS 26 or later. The owner wants most
people to stay away from it unless they know what they are doing. So when macOS is picked on either
card:

- a warning sits between the switch and the button: a triangle icon, **"Experimental on macOS"**,
  and one paragraph. The text is the mock-up's, in both languages (`macTitle`, `macDesktop`,
  `macTerminal`); in English, for the desktop client: "It runs only on a Mac with Apple Silicon (M1
  or later) and macOS 26 or later. It isn't signed by Apple, so macOS refuses to open it at first:
  you have to allow it in System Settings › Privacy & Security. Download it only if you know what
  that means." The terminal's says "run" where this says "open";
- the button says **"Download for macOS (experimental)"**;
- without JavaScript, the macOS line of the list of three files carries the same warning.

The requirement is the clients' to fix, not the site's: the owner has opened
`conectionist/romanian_whist_desktop#64` (the macOS release runs only on Apple Silicon with macOS 26
or later) and `conectionist/romanian_whist_terminal#55` (the release binaries need macOS 26 on Apple
Silicon, and Ubuntu 24.04 on Linux). When they are fixed, the warning's first sentence changes
([Later](#later-when-there-is-a-reason)).

The Home page's platform chips still say "Windows, Linux, macOS": the label is where the download
is.

**How to start each one**, from the mock-up; the AppImage's line is the desktop README's:

| | Windows | Linux | macOS |
|---|---|---|---|
| Desktop | Unzip it and run `bin\romanian_whist_desktop.exe`. | The AppImage: Make it executable, then double-click it. Ubuntu 22.04 or later. The tarball: Unpack it and run `bin/romanian_whist_desktop`. Ubuntu 22.04 or later. | Unpack it and open `romanian_whist_desktop.app`. |
| Terminal | Run it from Windows Terminal or PowerShell. | Make it executable (`chmod +x`), then run it. Ubuntu 24.04 or later. | Make it executable (`chmod +x`), then run it from Terminal. |

**The split button** (M19). Where a system has more than one file, which today is only the desktop
client on Linux, the gold button keeps its label and downloads the first file, and an arrow at its
end is a button of its own (`aria-expanded`, `aria-controls`) that opens a list of the files, each
a download link with its format and size. Picking a file from the list downloads it, and the
card's File, SHA-256 and Start lines then describe that file. Escape, a click elsewhere or focus
leaving the list closes it. A system with one file keeps the whole button.

**The OS switch.** Three buttons with `aria-pressed`, in a group labelled for its client. Picking
one changes that card's button, file and start line; the two cards switch on their own. **The
switches start on Linux for a Linux visitor, and on Windows for everyone else** (D8): a Mac, an
iPad, a phone and anything the browser doesn't name included, as the mock-up does. They never start
on macOS; a Mac user picks it themselves and sees its warning. The owner chose this so that most
people won't install the experimental builds. The system comes from
`navigator.userAgentData.platform`, else the user-agent string (Android's says Linux too, and is not
Linux here); a Mac user-agent with `navigator.maxTouchPoints` above 1 is an iPad (iPadOS says it is
a Mac), which is not Linux and starts on Windows. **Without JavaScript** the switch and the arrow
are not shown, and the card lists every file (the desktop client's four, the terminal client's
three), each with its own button and start line. The script that runs before the first paint
([§7.3](#73-picking-the-language-by-location)) also names the starting system on `<html>`, so the
page is drawn once, with the right file, and a browser that runs no script gets the whole list.

**Release facts** come from [§8](#8-release-data). The date is written in the page's language with
`Intl.DateTimeFormat` and `timeZone: 'UTC'`, so it is the release's own day wherever the build runs:
"25 Nov 2026", "25 nov. 2026". The size is rounded: "44 MB", "613 KB". Under File, a small
"SHA-256" line gives the digest GitHub reports (D18, M10).

### 6.4 Screenshots

`canvas/Screenshots.dc.html`; `screenshots/en-screenshots.jpg`, `ro-screenshots.jpg` and their
`-phone`, `en-screenshot-viewer.jpg`, `en-screenshot-viewer-phone.jpg`.

1. **Title and tagline,** "See it in play.", then **the filters**: All 18, Desktop 8, Terminal 6,
   Browser 4. The counts are computed from the data.
2. **The grid,** three columns at 1440 px, two on a tablet, one on a phone. Each tile is a link to
   the full picture, with a thumbnail in a 16:10 box (terminal pictures whole, on `--terminal-bg`;
   the others cover the box), a client badge and the caption. The order is the mock-up's:
   desktop, browser, terminal.
3. **In motion:** the desktop and terminal clips side by side, each with its caption (M6). The
   Romanian page's desktop clip is the client's Romanian one (M20). Each has the browser's own
   controls until its script puts a round pause button at its lower right corner (44 px inside a
   1 px gold border, 40% black).

**The filters** are buttons with `aria-pressed`. A filter hides the other tiles and the counts stay.
Without JavaScript the filters are not shown, and every tile is: they are `display: none` until the
script in `<head>` has put `data-os` on `<html>`, the same proof as Downloads'. A count is drawn at
80% of its filter's colour (M21).

**The viewer** is a `<dialog>`, drawn in the page and closed, and opened with `showModal()` when a
tile is clicked (the link's own navigation is cancelled; a modified or middle click still follows
it). The tile's link is the one full-size WebP that the image pipeline makes, and the viewer shows
that same file. It shows the picture, the client, the caption and "3 of 18" (announced politely),
with Previous, Next and Close buttons. Focus starts on Close. Escape closes it (the dialog's own
behaviour), and so does a click on its dark ground, if the press and the click were both on it. The
left and right arrow keys move through the pictures **while the dialog is open** (the listener is on
the dialog, never the document), Previous and Next go round at both ends, and the order follows the
current filter. While a picture loads, the one that was there is not shown, in a box the size it
will be, so a caption is never under another picture; one that arrives after the visitor has moved
on is ignored. Focus returns to the tile that opened it, set by the script, since Safari doesn't
focus a clicked link. The page behind doesn't scroll while it is open. On a phone, Previous and Next
sit below the picture, in a row under its caption, and a swipe moves too: the first finger makes it,
a second one down makes it a pinch, which moves nothing, and the visitor can pinch-zoom the picture.
While zoomed in, the browser pans the picture both ways and no drag is a swipe; zoomed back out, the
swipe works again. In a window too short for the picture, its caption and the buttons, the dialog
scrolls: nothing is cut off above, and no button lies on the caption or on the picture.

**The clips** start by themselves when a third of them shows, and only if the visitor hasn't asked for
less motion; a visitor's pause sticks, and under reduced motion nothing plays until Play. A clip the
visitor started plays while any of it shows, and no clip plays when none does. They stop while the
viewer is open, which covers them, and go on when it closes by the same rules.

**The data**, in `src/data/screenshots.ts`: 18 entries, each with its file, its client and a caption
key, and a foreign word for the two English captions that name a Romanian one (the page marks it
with `lang="ro"`, §7.1); and the clips of each language. The captions are the mock-up's, in `en.ts`
and `ro.ts`.

### 6.5 About

`canvas/About.dc.html`; `screenshots/en-about.jpg`, `ro-about.jpg` and their `-phone`.

1. **Title, tagline and the four contents chips**, which link to the sections below.
2. **The game** (`#game`): three paragraphs beside the forehead-round screenshot.
3. **Rules and scoring** (`#rules`): the deal, the bidding, the play, as numbered steps; beside them
   the scoring table (exact bid: 5 + bid; a miss: minus the difference; 5th exact bid in a row:
   +10; 5th miss in a row: −10) and its note; then the link to the engine's `docs/RULES.md` ("(in
   English)" on the Romanian page).
4. **Nine computer players** (`#opponents`, the mock-up's id; "Nouă roboți" in Romanian): a table
   in a box, with a thin line between its two columns. The table asks for 620 px. Where its box is
   narrower, as a phone's is, it fits the box instead of scrolling (M22): the first column is as wide
   as its longest name, the grouped row's name is on two lines, and the descriptions wrap. The box
   scrolls sideways only when a visitor has enlarged the text. It is a region named by the section's
   heading and can take the keyboard's focus at every width, so the arrow keys scroll it then; it
   needs no script.
5. **Open source** (`#source`): five cards, one per repository (engine, desktop, terminal, server,
   browser), each with its licence. Android has none: its repository is private, with no app yet, so
   it is not on the page and nothing links to it.
6. **Credits** (`#credits`; "Mulțumiri" in Romanian), new (M7, D14), as the owner decided on
   2026-12-02: rows in a quiet box, each with its label, and three links. There are four, and a
   fifth, **Visits**, only where visits are counted ([§12](#12-security-and-privacy)).
   - **Card art:** "Vector Playing Cards" by Byron Knoll, in the public domain, linked to its page
     on OpenGameArt.
   - **Fonts:** Playfair Display, Cormorant Garamond and Alegreya Sans, under the "SIL Open Font
     License", linked to the licence.
   - **Portraits:** the players' portraits in the screenshots were generated with AI image tools,
     named as the desktop README names them (ChatGPT, Meta AI, Lumo and Claude).
   - **Android robot:** "The Android robot is reproduced or modified from work created and shared
     by Google and used according to terms described in the Creative Commons 3.0 Attribution
     License." It is Google's wording, kept in English on both pages (in an element with
     `lang="en"` on the Romanian one), with the licence linked.

   If the language is ever picked by IP address with DB-IP's country database
   ([§7.3](#73-picking-the-language-by-location)), its credit goes here too.

The section ids are the same in both languages, so `#rules` works from either.

**The facts are checked against their sources in phase 5:** the rules and scoring against the
engine's `docs/RULES.md`, the computer players against the desktop README's table, the Romanian terms
against the desktop client's translation ([§7.2](#72-the-romanian-words)).

### 6.6 The 404 pages

Not in the mock-up (M7). The header and footer, the ornament, a title ("Cartea asta nu e în pachet."
/ "This card isn't in the deck."), one line, and the gold button to Home. The owner approves the
copy. Both pages are `noindex`, have no `hreflang` links, and are served at any depth, so every link
and file in them is absolute from the root, base path included. Their language menu leads to the
other language's Home, since a missing page has no twin.

**Where each is built.** Astro writes only the exact `/404` route as `404.html`; every other page is
laid out by `build.format`. So `src/pages/404.astro`, Romanian, becomes `dist/404.html`, and
`src/pages/en/404.astro`, English, becomes `dist/en/404/index.html`.

**Where each is served.** Caddy answers a missing path under `/en/` with `/en/404/index.html`, and
any other with `/404.html`, both with status 404 ([§14.3](#143-docker)). A host that answers every
missing path with the root `404.html` would show the Romanian page for a path under `/en/` too;
the site is not served by one ([§14.4](#144-hosting)).

---

## 7. Languages

### 7.1 How

- **Two copies of every page**, Romanian at the root and English under `/en/`, with English slugs in
  both (D4). Astro's i18n routing is configured with `ro` as the default locale, not prefixed, and
  `en`: `defaultLocale: 'ro'`, `locales: ['ro', 'en']`, no prefix for the default.
- **The text lives in two dictionaries.** `src/i18n/ro.ts` and `src/i18n/en.ts` each export one
  object; `en.ts` is the source, and `ro.ts` is of the same type (`typeof en`), so a missing or
  extra key is a type error. Lists (screenshots, computer players, repositories) keep their text in the
  dictionaries too, keyed by id.
- **`t(lang)`** returns the dictionary; components take `lang` as a prop. Dates and sizes are
  formatted with `Intl`, in the page's locale (`ro-RO`, `en-GB`).
- **The language menu** links to the same page in the other language, keeping the `#section`. When
  the visitor picks a language, it is kept in `localStorage` under `whist-site-lang`, as `ro` or
  `en` (with `try`/`catch` around every access: a blocked storage just means nothing is kept). The
  pick is read only by the language script of [§7.3](#73-picking-the-language-by-location), and
  there it wins over the visitor's location.
- **`hreflang`** links on every page, and in the sitemap, pair each page with its other language;
  `x-default` points at the English page.
- **Each element in a language other than the page's** has its own `lang`: "English" and
  "Română" in the menu, the repository names. The phrase that says a link opens a new tab
  ([§10.1](#101-accessible-as-built)) has the page's language wherever it is, inside those too.

### 7.2 The Romanian words

The site uses the words the clients' own translations use, so the site and the games say the same
thing: the desktop client's (`i18n/romanian_whist_desktop_ro_RO.ts` in `romanian_whist_desktop`), and
for the computer players the browser client's (`src/i18n/ro.page.json` in `romanian_whist_web`). The
mock-up already does:

| English | Romanian |
|---|---|
| trick, tricks | mână, mâini |
| bid (noun / verb) | licitație / a licita |
| trump | atu |
| the suit led | culoarea de jos |
| forehead round | Fruntea |
| hidden round | Neveul |
| rules | Regulament; "Regulile pe scurt" for the short rules |
| round history | Istoricul rundelor |
| final results | Rezultate finale |
| Random, First card, Low risk, Ducking, Cyborg | Aleatoriu, Prima carte, Risc mic, Eschivă, Cyborg |
| Reckoner Alpha, Beta, Gamma, Delta | Socotitor Alfa, Beta, Gama, Delta |
| computer player | robot, roboți |

**The computer players are "robot", "roboți"** (the browser client's word, decided by the owner,
2026-11-26): "Nouă roboți", "înlocuit de un robot", "oameni sau roboți", "fiecare robot". In English
they are "computer players", everywhere: not "opponents" and not "bots". The browser client says
"Robot: %1", "ocupă-l cu un robot" and "%1 a fost înlocuit de un robot"; the desktop client says
"Adversari" for its settings heading and "Bot" for a seat's name (`Bot %1`), and the site doesn't use
those.

**Romanian is written with the comma below:** ș and ț, never the cedilla forms ş and ţ. A unit test
fails on a cedilla anywhere in `ro.ts`.

**The game's name is Romanian Whist in English and Whist in Romanian** (D6, decided by the owner):
in the logo, the home page's title, the footer, the page titles, the sharing pictures and the
structured data. In running Romanian text it is "Whist" too ("Whist e un joc de cărți…").

### 7.3 Picking the language by location

The game is mostly played by Romanians, so Romanian is the default, and the visitor's location
decides when it should not be (D5, decided by the owner). **A visitor from Romania or the Republic
of Moldova gets Romanian; one from anywhere else gets English.** It looks at the location only, not
at the browser's language setting.

**The decision** is one pure function, `chooseLanguage()` in `src/scripts/language-choice.ts`, which
the browser script calls and the unit tests exercise. In this order:

1. **No twin:** a page with no page of the same content in the other language (the 404 pages) stays.
2. **A crawler,** recognised by its user agent: stays. The test has three parts: a list of named
   crawlers, whatever their capitals (Googlebot, bingbot, DuckDuckBot, YandexBot, Baiduspider,
   Applebot, Amazonbot, PetalBot, AhrefsBot, SemrushBot, GPTBot, OAI-SearchBot and the like, and the
   link-preview fetchers, such as facebookexternalhit, Slackbot and Twitterbot); `bot`, `crawler`
   and `spider` as whole words; and any word that ends in `Bot` with a capital B and the rest
   small, as crawlers write their names, so one that is not on the list is still caught. It never
   matches the letters "bot" inside another word otherwise: phone models such as CUBOT and Cubot
   appear in WebView user agents. It doesn't match `HeadlessChrome`, so the browser tests exercise
   the script.
3. **Not the first page of the visit** (below): stays. The visitor is moving through the site, and
   clicking a language link is such a move.
4. **The language to show** is the visitor's pick when there is one (`localStorage`,
   `whist-site-lang`: it always wins), else Romanian for a visitor from Romania or Moldova, else
   English. When the location can't be told (below) and there is no pick, the page stays.
5. **If that is the page's own language,** it stays. Otherwise it goes to the page's twin.

It works both ways: a visitor from abroad who lands on a Romanian page goes to its English twin, and
one from Romania or Moldova who lands on an English page goes to its Romanian twin. It moves with
`location.replace()`, so the back button isn't trapped on a page that would send the visitor on
again, and it keeps the query and the `#section`.

**The first page of a visit** is the first page this tab loads from outside the site: the script
reads a marker in `sessionStorage` (`whist-site-visit`), and when there is none, sets it and goes on
to decide. When `sessionStorage` can't be used (every access has a `try`/`catch`), the script does
nothing, because it could not tell the first page from the rest, and moving a visitor on every page
would trap them in a language they have just left.

**A language link opened in a new tab** starts a new visit there, so the pick must already be
stored when the tab opens. A click stores it, and so does the middle button. **A known limit:** the
browser's own menu ("Open link in new tab") tells the page nothing, so that tab has no pick, and a
visitor abroad who opens "Română" that way is sent back to English. Storing the pick when the menu
opens would also store it for a visitor who only copies the link, which is worse; a plain click
on the link is the way out.

**The twin's address** comes from the page's own `<link rel="alternate" hreflang>`, and the script
keeps only its path, so a preview or a mirror stays on its own origin. A page with no such link has
no twin.

**The location is the browser's time zone.** The script, a few lines loaded blocking in
`<head>` so the page doesn't flash in the wrong language, reads it with
`Intl.DateTimeFormat().resolvedOptions().timeZone`:

- `Europe/Bucharest`, `Europe/Chisinau` or `Europe/Tiraspol`, which older systems name for
  Moldova, counts as Romania or Moldova;
- `UTC`, its other names (`GMT`, `UCT`, `Zulu`, `Universal`, `Greenwich`) and `Etc/*` count as
  "can't tell", and so does no time zone at all: a browser that hides its time zone (Tor Browser,
  Firefox with `resistFingerprinting`) reports UTC, and UTC isn't a location, so the script stays;
- anything else counts as abroad.

Nothing leaves the browser. The script is a classic script, not a module: an Astro `<script>` is a
deferred module, which would run after the first paint. It is built into one small classic script,
an IIFE, from `src/scripts/language-redirect.ts`, by a small integration
(`integrations/language-script.mjs`) that calls Vite's own `build()` in library mode and writes the
result to `_astro/language.<hash>.js` (Vite 8 lists esbuild only as an optional peer, so it can't
be relied on). It is loaded with `<script src>`, like every script of the site
([§12](#12-security-and-privacy)); phase 1's outcome has the details
([Phase 1](#phase-1-the-base--m--complete)). Without JavaScript the page stays as asked.

**Not built: the country from the visitor's IP address.** The owner put it off on 2026-12-08: it
was a thing nice to have, worth a small effort and no more. It would take a Caddy built with a
third-party module, a country database refreshed every month, the visitor's real address where
another proxy stands in front, and a wait or a flash on the first page of a visit, since the time
zone is known at once and a server's answer is not. Its gain is small and cuts both ways: it is
right where a device's clock is set to another zone or hidden, and wrong behind a VPN and for a
visitor abroad for a few days. Either way a wrong pick costs one click on the language menu. It
is under [Later](#later-when-there-is-a-reason), and what follows is how it would be built. The
country would be looked up on the server, in a local country database, with no third party:

- a Caddy built with a GeoIP module, for example `caddy-maxmind-geolocation`, through `xcaddy`;
  the image gets a build stage for it;
- a free country database refreshed monthly: **DB-IP Lite Country**, under CC BY 4.0 with no key,
  or **MaxMind GeoLite2**, with a free key. Which one is decided then, and DB-IP's credit goes
  in About's credits if it is used.

Where the decision is made had two ways; the owner chose the second (D23):

- **Caddy decides on the first request** and redirects. It needs a `lang` cookie for the visitor's
  own pick, and Caddyfile rules would have to skip crawlers by user agent. Not chosen.
- **Caddy answers a same-origin `/country` endpoint,** `ro` or `en`, which the same script asks
  first, falling back to the time zone when the answer is late or missing.

**The `/country` endpoint, decided by the owner, 2026-11-26.** The decision stays in one place, with one set of rules and
one set of tests, whether the answer comes from the IP address or the time zone. The pages stay the
same bytes for everyone, so a crawler never sees one page for some visitors and a redirect for
others, and caching is untouched. No cookie is needed, so D11 holds as written: the pick stays in
`localStorage`. Its cost is a short wait for the answer on the first page of a visit, where Caddy's
redirect would have none; whoever builds it decides whether the page waits for it or moves the
visitor once it comes.

**Tests** ([§13](#13-testing)): unit tests for the decision (time zone, stored pick, crawler, the
`sessionStorage` marker), and an end-to-end test that sets Playwright's `timezoneId`
(`Europe/Bucharest`, then `America/New_York`) and checks where the landing page ends. **What can go
wrong** is in [§16](#16-risks): a time zone is not a location, and search engines and redirects.

---

## 8. Release data

The Downloads page, and the badge on its cards, show the latest release of the desktop and terminal
clients. `src/data/releases.ts` reads them **when the site is built**, from GitHub's REST API:

```
GET https://api.github.com/repos/conectionist/romanian_whist_desktop/releases/latest
GET https://api.github.com/repos/conectionist/romanian_whist_terminal/releases/latest
```

with the workflow's `GITHUB_TOKEN` when it is set (CI), and without it locally. From each answer it
keeps `tag_name`, `published_at`, `html_url`, and for each asset its `name`, `size`,
`browser_download_url` and `digest`. It picks the assets of each system by the end of their names.
Where a system has two, the first is the button's and the list has both (M19):

| Client | Windows | Linux | macOS |
|---|---|---|---|
| Desktop (`romanian_whist_desktop-<v>-…`) | `-windows.zip` | `-linux-x86_64.AppImage`, then `-linux.tar.gz` | `-macos.tar.gz` |
| Terminal (`terminal_romanian_whist-<v>-…`) | `-windows.exe` | `-linux` | `-macos` |

These are the names of the current releases, desktop `v2.6.0` and terminal `v2.5.7`, checked on
2026-12-08: the desktop's are 27 to 40 MB, the terminal's 0.3 to 0.6 MB, and each has a SHA-256
digest. The AppImage came with `v2.3.0`.

**Known places only** ([§12](#12-security-and-privacy)): a file whose address is not under
`https://github.com/conectionist/<repository>/releases/` is treated as missing.

**When it fails**, because GitHub can't be reached or an expected file is missing:

- the build uses `src/data/releases.fallback.json`, the last good answer, committed, and says so
  in its log and in the CI job's summary, which names the releases it found either way;
- a missing system's button falls back to that client's releases page; when only the AppImage is
  missing, the tarball is the button, with no arrow;
- an image that is published is never built that way. Its build is strict
  (`RELEASES_STRICT=1`) and fails instead, on a tag, on `master` and in the daily refresh alike, so
  a broken mapping is noticed and not published, and the server keeps the image it has.

`RELEASES_API_URL` names another address for the API, which is how a test builds the site with
GitHub out of reach. The request gives up after ten seconds.

`npm run releases:update` refreshes the fallback file by hand.

**Keeping it current** (D9): a daily job, `refresh.yml`, publishes the site's image again when a
client has released since it was built ([§14.6](#146-ci-and-automation)), and the owner then
updates the server by hand. Later, the desktop and terminal release workflows could start that job
at once (a `repository_dispatch` with a token that can reach this repository); that is a change
in those repositories, and the owner's call.

The mapping and the fallback are unit-tested with a recorded answer of each API call
(`tests/unit/fixtures/`).

---

## 9. Assets

### 9.1 Where they come from

| Asset | Source | Into |
|---|---|---|
| Card faces A♠ K♥ Q♣ J♦ 10♠ A♥, the card back | `romanian_whist_web/public/cards/` (WebP and SVG, from the desktop client's art) | `src/assets/cards/` |
| The felt texture | `romanian_whist_web/public/table/felt.webp` | `src/assets/textures/` |
| Desktop screenshots, 8, two of them Romanian | `romanian_whist_desktop/docs/readme/` and `docs/readme/ro/` (PNG) | `src/assets/screenshots/desktop-*` |
| Terminal screenshots, 6 | `romanian_whist_terminal/docs/readme/` (PNG) | `src/assets/screenshots/terminal-*` |
| Browser screenshots, 4 | the browser client's look page ([§9.2](#92-the-browser-screenshots)) | `src/assets/screenshots/browser-*` |
| The three clips | `gameplay.gif` in the desktop's and the terminal's `docs/readme/`, and the desktop's Romanian `docs/readme/ro/gameplay.gif` (M20) | `src/assets/video/` ([§9.3](#93-the-clips)) |

**`tools/import_assets.py`** copies them from checkouts beside this repository (`../romanian_whist_*`,
or the paths it is given) and writes `src/assets/SOURCES.md`: each file, where it came from, and the
source repository's commit. The pictures are committed; the tool is how they are refreshed when a
client's screenshots change. The originals go in as they are (PNG); the image pipeline makes the
sizes the pages need, so no hand-made resizing is kept.

`docs/site-mockup/assets/` already holds every picture, as WebP; they can seed phase 1, but the
import tool is the lasting way.

### 9.2 The browser screenshots

The browser client has no committed screenshots. Its look page draws the game from fixtures with no
server. In a checkout of `romanian_whist_web` with its server submodule:

```
git submodule update --init libs/romanian_whist_server
npm ci
npx vite build --mode look
npx vite preview --mode look --outDir dist-look --port 4174
```

then `look.html?shot=menu`, `hand-8-cards`, `sheet-online` and `sheet-lobby` at 1920×1080
(the mock-up's four). **The import tool does this, with `--browser-shots`** (phase 3, since
Downloads' Browser card shows `sheet-online`): it exports the browser client's `origin/master` and
its server submodule into a temporary folder, so the checkout beside this repository is not
touched, builds the look page under `nice`, and `tools/browser_shots.mjs` takes the four pictures
with Playwright into `src/assets/screenshots/browser-*.png`. Its phone-width pictures are not used:
the browser client is not laid out for upright phones yet.

### 9.3 The clips

The three GIFs (the desktop's English and Romanian, the terminal's) become WebM (VP9) and MP4
(H.264, `yuv420p`, `+faststart`), with no sound track, at their own size (cut by a pixel where it is
odd, never scaled), and a poster, the first frame, as WebP. `tools/make_clips.sh` runs ffmpeg under
`nice` with two threads, at a constant frame rate, so that a long hold is a run of repeated frames
and the video ends when the GIF does; it fails when a video's length differs from the GIF's by
more than 0.1 s. `python3 tools/import_assets.py --clips` reads the GIFs from the clients'
`origin/master`, runs it, and writes a "The clips" section of `src/assets/SOURCES.md` that the other
modes keep. The files are committed, since the image's build has no ffmpeg.

| Clip | GIF | WebM | MP4 | Length |
|---|---|---|---|---|
| Desktop | 1.6 MB | 319 KB | 317 KB | 23.33 s, 1280 x 720 |
| Desktop, Romanian | 1.2 MB | 194 KB | 194 KB | 17.83 s, 1280 x 720 |
| Terminal | 385 KB | 194 KB | 297 KB | 46.5 s, 812 x 852 |

Each stays under the budget's 800 KB ([§11](#11-search-engines-sharing-and-speed)). On the page:
`<video muted loop playsinline preload="none" poster="…" controls>` with the WebM source first, then
the MP4, so nothing of a video loads until it plays. The `controls` are the browser's own, for a
visitor without JavaScript; the script removes them and shows its round pause button, and plays a
clip only while it is on screen (an `IntersectionObserver`) and the visitor hasn't asked for less
motion ([§10.4](#104-motion)). axe asks for captions on every `<video>`; the clips have no sound
track, so the accessibility test lets that one result through for an element marked as a clip, and a
browser test proves that no audio is decoded.

### 9.4 Fonts, icons and images made for the site

- **Fonts:** the three `@fontsource` packages, only the weights of [§5.2](#52-type), Latin and Latin
  Extended. The two used above the fold (Playfair Display 700, Alegreya Sans 400) are preloaded:
  their Latin files on every page; Alegreya Sans's Latin Extended file too on the Romanian pages,
  whose header has ă; and Playfair Display's where the page's title has a letter outside the Latin
  file, such as ă, ș or ț. That is two files on an English page and three or four on a Romanian
  one.
  `font-display: swap`. Each font's OFL notice ships with it.
- **Icons:** the mock-up's inline stroke SVGs, in `Icon.astro`, `currentColor`. **The Android robot**
  is drawn inline too, as a filled shape (the paths are in `canvas/Downloads.dc.html`): `--android`
  (`#3ddc84`) on Downloads' card, and muted, `--ink-faint`, in the chips of Home's row of clients
  and platforms band. It is Google's work, used under the Creative Commons 3.0 Attribution License,
  and credited in About ([§6.5](#65-about), D14).
- **Favicon:** the gold spade on `--felt`, as SVG, a 32 px ICO, a 180 px Apple touch icon and
  192/512 px PNGs, made once from the SVG (the browser client's `tools/make_icons.py` does the same
  and can be adapted).
- **Sharing pictures:** 1200×630, one per language: the title, the ornament, the tagline and the
  card fan, on the felt. `node tools/make_og.mjs` draws them with Playwright from two pages of the
  site's own, `src/og/`, which only the dev server has, so no build ships the pages. They are kept
  in `public/og/` as JPEGs under 300 KB, and are drawn again when Home's title or tagline changes.

---

## 10. Accessibility, phones and motion

### 10.1 Accessible as built

- Real elements: links for navigation, buttons for actions, `<details>` and `<dialog>` where they
  fit; never a click handler on a `div`.
- One `<h1>` per page, headings in order, landmarks (`header`, `nav` with labels, `main`, `footer`),
  a skip link to `main`.
- A visible focus ring, 2 px `--focus` with an offset, on every interactive element (M13).
- Alt text on every picture that says something; the decorative ones (the card fan, the ornament,
  icons) are `alt=""` or `aria-hidden`.
- Targets at least 44 px high, the footer's links and links inside sentences included (M14).
- A link that opens a new tab says so after its text, in a span hidden from sight: "(opens in a new
  tab)", "(se deschide într-o filă nouă)" (M23, [§12](#12-security-and-privacy)).
- Contrast at least 4.5:1 (3:1 for large text), measured on the felt as it is rendered, not on
  `--felt` ([§5.1](#51-colours)): checked by axe on every page, in both languages, at each width,
  with axe's "incomplete" results counted as failures and the pixels behind text sampled where axe
  can't tell ([§13.2](#132-in-the-browser-playwright)).
- Everything works with the keyboard alone, the viewer and the menus included.

### 10.2 Phones and narrow windows

The site is for phones as much as for wide windows, and **the mock-up has both layouts**: every
page at 390 px in both languages (`screenshots/*-phone.jpg`), the phone menu open and the viewer
open on a phone. Its CSS has two breakpoints, which the site keeps:

- **880 px and below:** the header's four links fold behind the Menu button (D13); the logo and the
  language menu stay;
- **600 px and below:** the side margin drops to 16 px; the header's name shrinks to 20 px and the
  Menu button to its icon; every grid is one column (features, Downloads' cards and notes,
  screenshots, repositories); the features lose their dividing rules for rules between them; the
  card fan sits under the hero's text at 62%; the page tops lose some padding; the screenshot
  filters are two by two; the viewer's arrows go below the picture; Downloads' version badges move
  under the card's title.

Between the two, and up from 600 px, the grids reflow by themselves (`auto-fit` with a minimum
column width), as the mock-up's do.

Each page phase checks its page at 360, 390, 768 and 1440 px, and shows the owner its 390 px
pictures beside the mock-up's. The computer players' table fits a phone (M22) and scrolls sideways in its own
box only when the text is enlarged; nothing makes the page scroll sideways (a browser test checks it at 360 px). Every target is 44 px at least,
on a phone too.

### 10.3 Without JavaScript

Every page reads fully and every link works without JavaScript: the language menu is a `<details>`,
the OS switch gives way to the three files, the filters disappear and every screenshot shows, and a
screenshot opens as a picture. The language script doesn't run, so the page stays as asked
([§7.3](#73-picking-the-language-by-location)).

### 10.4 Motion

The only motion is the screenshot tiles' small lift on hover, the clips, and the menus opening.
Under `prefers-reduced-motion: reduce`, the lift and any transition are off and the clips don't
play by themselves.

---

## 11. Search engines, sharing and speed

- **Each page** has its title and a description in its language, a canonical URL, and `hreflang`
  links to `ro`, `en` and `x-default`, which points at the English page. The two 404 pages have
  none, and are `noindex`.
- **Redirects and crawlers.** The language script ([§7.3](#73-picking-the-language-by-location))
  skips crawlers, so a search engine always gets the page it asked for; `hreflang` and the canonical
  URLs tell it about both languages.
- **`sitemap-index.xml`** from `@astrojs/sitemap`, with the language pairs, and **`robots.txt`**
  pointing to it by its whole address, base path included, and letting every crawler in. It is
  written by the build (`src/pages/robots.txt.ts`), since a file in `public/` could not know the
  address. At the site's own domain it is at the root of the host, where crawlers read it. The
  sitemap is also submitted by hand, so that the first crawl doesn't wait to be found. Google
  Search Console has it since 2026-12-09, under a property for the whole domain, which the owner
  verified by a DNS record and which needs nothing in the site. Bing Webmaster Tools is still to
  do ([§19](#19-left-to-do)).
- **Open Graph and Twitter tags** on the four pages: the type, the site's name, the title, the
  description, the page's address, the sharing picture of the page's language with its size and
  its alternative text (the brand and the tagline, which is what the picture says), `og:locale`
  of the page's language (`ro_RO` on the Romanian pages, with `en_GB` as `og:locale:alternate`;
  the reverse on the English ones), and Twitter's large card. The 404 pages have none.
- **Structured data** on Home: one JSON-LD `VideoGame` with the name in the page's language and
  in the other, the description, the address of Home in that language, the sharing picture, both
  languages, the platforms, two to six players, that it is free, both licences' addresses (GPL-3.0
  and AGPL-3.0, as the repositories have them), the Downloads page, and the game's own address as
  its play action. Small (D19). It is a `<script
  type="application/ld+json">`, which is data, not a script, so the content-security-policy doesn't
  block it ([§12](#12-security-and-privacy)).
- **Speed:** static HTML; JavaScript only for the small scripts of [§4](#4-code-layout), a few
  kilobytes in all; responsive images, lazy below the fold, with their sizes set so nothing jumps;
  two preloaded fonts (two files on an English page, three or four on a Romanian one:
  [§9.4](#94-fonts-icons-and-images-made-for-the-site)). **Budgets**, no Lighthouse needed: each page's HTML, CSS and JavaScript together
  under 100 KB gzipped, and each clip under 800 KB, checked by `tools/check_budgets.mjs` on the built
  `dist/` in every build (`npm run build`, CI's and the image's: it uses Node's own modules only);
  and the images a page loads before any scroll under 400 KB at 1440 px. Which pictures load is the
  browser's decision, so that half is a browser test, `tests/e2e/budget.spec.ts`: it opens every
  page at 1440 x 900 without scrolling, adds up the bytes of the pictures it received, and fails
  over 400 KB or if any video byte was fetched.

---

## 12. Security and privacy

- **No cookies, and nothing from third parties** (D11). Fonts, pictures and scripts are the site's
  own. A visitor's browser asks anyone else only for the links they click (the game, GitHub) and,
  where the server names one, the owner's own Rybbit.
- **Visit statistics are optional, and off unless two variables say otherwise** (D11):
  `RYBBIT_SITE_ID` and `RYBBIT_SCRIPT_URL`, read when the container starts, with no default. Caddy's
  `map` checks them against one pattern, which is what keeps a value from breaking out of a header
  or of JSON, and answers `/analytics.json`, never kept: the two values when both are usable, `null`
  when both are empty, and `"invalid"` otherwise. Only in the first case does it add Rybbit's origin
  after `'self'` in `script-src` and `connect-src`. The build ships `null` there too, for a dev
  server, a preview or a mirror. A page's script (`src/scripts/analytics.ts`) waits for `load`, and
  on a page the browser only prepares ahead of a visit for the visit too, reads the answer and adds
  Rybbit's script, and About's Credits then say that visits are counted, at which host, and what is
  counted: the pages opened, the links to other sites followed, the site the visitor came from, the
  browser and its language, the system, the screen size and, from the IP address, the approximate
  location and the internet provider. Nothing on the page waits for any of it. Most failures leave
  one warning in the console; a host that hangs gives none until the browser gives up.
- **One content-security-policy, and no inline code at all.** The site has no inline `<script>` and
  no inline `<style>`, no `style=` attribute and no event-handler attribute, and no `data:` address.
  Every stylesheet is a file (`build.inlineStylesheets: 'never'`), and every script is a file (the
  language script, which must run before the first paint, is a plain blocking `<script src>` in
  `<head>`, [§7.3](#73-picking-the-language-by-location)). Two settings keep it so, both in
  `astro.config.mjs`: Astro 7 inlines a processed script that has no imports when it is under
  `build.assetsInlineLimit`, and Vite turns small `url()` assets into `data:` URIs, which
  `img-src 'self'` and `font-src 'self'` would block; **`vite: { build: { assetsInlineLimit: 0 } }`**
  stops both. Nothing is styled from a script except through classes and custom properties set in
  the stylesheets. So `'self'` covers everything the site has, and **one
  policy, written once, serves both as Caddy's header and as the pages' `<meta http-equiv>`.**
  Astro's own hashed policy is not used: a header with `script-src 'self'` would block the
  inline code that Astro's hashed `<meta>` allows, since the browser applies both. A JSON-LD block is
  data, not a script, and the policy doesn't touch it.
  The policy, to which Rybbit's origin is added in `script-src` and `connect-src` when statistics are
  on:

  ```
  default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self'; font-src 'self';
  connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'
  ```

  With it, in Caddy: `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, and no
  `Server` header. These are the browser client's Caddyfile's, with one difference: its
  `form-action` is `'self'`, and the site's is `'none'`, because the site has no forms. **In the
  Docker image, Caddy sends them as headers** ([§14.3](#143-docker)). **Every built page also
  carries the policy in a `<meta http-equiv>`**, for a host that sends no headers, such as a
  preview or a mirror, without
  `frame-ancestors`, which a `<meta>` ignores, and the referrer policy as `<meta name="referrer"
  content="no-referrer">`, both before anything the page loads. They are in the image's pages too,
  where the browser applies the header and the `<meta>` together; the dev server's
  pages have neither, since Vite's own code is inline. The `<meta>` is fixed when the image is built,
  before Rybbit's address is known, so its `script-src` and `connect-src` also allow `https:`: the
  header, which names Rybbit's origin alone, is what limits a visitor, and a host that sends no
  header allows any https script. The policy is written once, in
  `src/data/csp.ts`, and the `<meta>`'s is derived from it. Checked three
  times: the check over `dist/` fails on any inline script (JSON-LD aside), `<style>`, `style=` or
  `on…=` attribute and any `data:` address, and on a page whose two `<meta>` tags are missing,
  different or after something it loads; a browser test adds an inline script, an inline style
  and a `style` attribute to every page and fails unless each is refused, on the preview and on
  the image; and every page must load with nothing refused.
- **What the language choice reads** ([§7.3](#73-picking-the-language-by-location)): the browser's
  time zone, read in the browser and sent nowhere; the visitor's own pick and a visit marker, in
  `localStorage` and `sessionStorage`, which are not cookies and are never sent to a server. When it
  moves a visitor who came from another site, it also keeps that page's referrer in `sessionStorage`
  (`whist-site-referrer`), since the pages send none: the next page's analytics script removes it,
  statistics on or off, and hands it to Rybbit in place of an empty `document.referrer`. The
  server is asked nothing about the visitor: the country by IP address is not built
  ([§7.3](#73-picking-the-language-by-location)).
- **On the owner's server, the game's Caddy stands in front of the site's**
  ([§14.3](#143-docker)). The site's own Caddy keeps no access log. The game's Caddy logs the
  site's requests as it logs the game's, and keeps them for 30 days; its CrowdSec judges them
  too. It holds the certificate and adds `Strict-Transport-Security`, which the site's Caddy, on
  plain HTTP behind it, does not send. It takes out the `Via` header it would add, so an answer
  still says nothing of what serves it.
- **External links** go to known places only (`links.ts`). Every one that is not a download opens
  in a new tab, with `target="_blank"` and `rel="noopener"`, and says so to a screen reader (M23,
  [§10.1](#101-accessible-as-built)); a link inside the site, and a link that downloads a file,
  opens no tab. Behind Caddy the site sends no referrer, and by the referrer policy `<meta>` above
  it sends none from any other host either, so `noreferrer` is not added to the links. The links to
  the game alone have `referrerpolicy="origin"`, which sends the site's origin and no more, so that
  the game's statistics can tell that a visitor came from the site. The
  build checks all of it ([§13.3](#133-after-the-build)).
- **The release data** is read at build time only; the visitor's browser never calls GitHub's API.
- **Dependencies** are pinned, updated by Dependabot ([§14.6](#146-ci-and-automation)), and `npm
  audit` runs in CI.

---

## 13. Testing

### 13.1 Unit tests (Vitest)

`tests/unit/`:

- **the dictionaries:** `ro` has every key of `en`, no value is empty, no Romanian value has a
  cedilla ş or ţ, and the screenshot captions exist for every entry of `screenshots.ts`;
- **About's text:** every string of `about` outside the Credits equals the string of the same key
  and language in `canvas/About.dc.html`, and none of the canvas's is left out; the computer
  players' rows add up to nine, and each of the five repositories has its text and its address;
- **release data:** the recorded API answers map to the six files with their sizes and digests; a
  missing asset falls back; a failed fetch uses the fallback file;
- **OS detection:** user-agent strings and `userAgentData` values of Windows, macOS, Linux, Android
  and iOS map as expected, and the switches start on Linux for Linux and on Windows for all the
  rest. **An iPad** (a Mac user-agent with `navigator.maxTouchPoints` above 1) is detected as an
  iPad, not a Mac, and starts on Windows; a real Mac (no touch points) is detected as a Mac and
  starts on Windows too;
- **the language choice** ([§7.3](#73-picking-the-language-by-location)): `chooseLanguage()` as a
  table of cases: the time zones `Europe/Bucharest` and `Europe/Chisinau` (home), `Europe/London`,
  `America/New_York` and an unknown one (abroad), `UTC`, `Etc/UTC`, `Etc/GMT-3` and none (can't
  tell: stays); a stored pick of each language winning over each location; crawlers (Googlebot,
  bingbot, a link-preview fetcher, a user agent with `bot` as a word) against ordinary Chrome,
  Safari, Firefox, `HeadlessChrome` and **a Cubot phone's WebView user agent**, which must not be
  taken for a crawler; the `sessionStorage` marker (first page, not first, storage unusable); a page
  with no twin;
- **formatting:** dates (with `timeZone: 'UTC'`, so a release at 23:30 UTC is that day in every
  zone the test runs in) and sizes in both locales;
- **`localizedPath`:** both languages, with and without a base path and a `#section`; Romanian adds
  nothing and English adds `/en`;
- **the policy:** the Caddyfile sends the policy of `src/data/csp.ts`, once, with Rybbit's origin
  only in `script-src` and `connect-src`, and the `<meta>`'s is the same without `frame-ancestors`
  and with `https:` in those two;
- **visit statistics:** the reading of `/analytics.json` and its bad shapes, the Caddyfile's pattern
  over the same good and bad values, the kept referrer and a storage that refuses it, and both
  compose files passing the two variables on;
- **the sharing pictures:** each is a JPEG of 1200×630 under 300 KB, and the pages they are taken
  from are added for the dev server and for no build;
- **the structured data:** the whole object in both languages, with an address for every licence
  the repositories have, and no `<` left in its text;
- **the build's check** ([§13.3](#133-after-the-build)): each of its rules on a small built site,
  failing and passing.

### 13.2 In the browser (Playwright)

`tests/e2e/`, against `astro preview`, Chromium:

- every page in both languages loads with no console error and no CSP violation; its `<html lang>`,
  title and `hreflang` are right (`x-default` on the English page); the 404 pages are `noindex`;
- **the language landing** ([§7.3](#73-picking-the-language-by-location)): with Playwright's
  `timezoneId` `Europe/Bucharest`, landing on `/` stays and landing on `/en/` goes to `/`; with
  `America/New_York`, landing on `/` goes to `/en/` and `/en/` stays; `Europe/Chisinau` as Bucharest.
  The second page of a visit is never moved, a stored pick wins over the time zone, a crawler's user
  agent is not moved, a 404 page is not moved, the query and `#section` are kept, and the back button
  leaves the site instead of returning to the page that moved; a `UTC` time zone is not moved. Every
  other test starts with the pick for the page's language already stored (an init script), so the
  language script never moves it;
- **a 404 page at any depth:** a missing path three levels down gets its language's 404 page,
  which finds its files and its links;
- the header: the current page is marked; the language menu opens with the mouse and the keyboard
  and goes to the same page in the other language, `#section` kept; the phone menu at 390 px;
- Downloads: each OS switch changes its card's button, file and start line, and the link is the
  file's; with JavaScript off, the three files are listed;
- Screenshots: each filter shows its count of tiles; the viewer opens from a tile, moves with the
  buttons and the arrow keys, goes round at both ends, follows the filter, closes with Escape, the
  button and a click on its ground, and gives focus back to the tile; on a phone, a swipe moves it,
  and while the visitor is zoomed in a drag pans the picture and moves nothing;
  with JavaScript off, a tile opens the picture and the clips have their own controls; a clip plays
  on screen, stops off screen, stays paused when the visitor paused it, plays nothing by itself under
  reduced motion, and decodes no audio;
- About: the chips land on their sections; the steps, the score table, the seven rows, the five
  cards and the credits are there, with their `lang` and `hreflang`; the footer's and Home's Rules
  links and the language menu land on `#rules`; the players' table fits its box at 390, 360 and
  320 px, and on both sides of the width where its layout changes; with its text enlarged it
  scrolls in its box, by the keyboard and by a real finger's drag, and the page does not; with
  JavaScript off, the chips and the box still work; the forehead picture is sharp at two and
  three times the density; the credits' label goes above its sentence where the box is narrow;
- **the size of the pictures a page loads before a scroll** (`budget.spec.ts`,
  [§11](#11-search-engines-sharing-and-speed));
- **accessibility:** axe finds nothing on any page, in either language, at 390, 768 and 1440 px,
  with the menus and the viewer open too, and on the plain pages at 360, 1024 and 1920 px;
- **contrast on the felt:** axe lists text over a background image as "incomplete", not as a
  violation, so the tests treat every incomplete colour-contrast result as a failure. Where axe
  can't compute a ground, the test makes the text transparent (a style the test adds with the
  context's `bypassCSP`), takes the rendered pixels of the element's box, and computes the text's
  contrast against each sampled pixel; the **minimum** over the pixels must be 4.5:1, or 3:1 for
  large text. Taking the minimum, not the lightest pixel, works for light text on a dark ground and
  for dark text on a light one, such as `--button-ink` on the gold button. **Gold headings**, every
  `h1` and the others with `background-clip: text` and `color: transparent`, have a check of their
  own, since the text has no single colour: each of the gradient's stops, taken as the glyph colour,
  against the felt sampled around the heading's box, at 3:1 (they are large text);
- **no inline code:** no inline script (JSON-LD aside), `<style>`, `style=` or `on…=` attribute and
  no `data:` address in any built page or stylesheet, which is also what confirms that
  `vite.build.assetsInlineLimit: 0` does its work ([§12](#12-security-and-privacy));
- **links that leave the site:** on every page, in both languages, each link that leaves the site
  and downloads no file has `target="_blank"`, `rel="noopener"` and an accessible name that ends
  with the phrase of the page's language, no other link has a target, each page has the number of
  such links it should, a real click opens a new tab and leaves the page where it is, and the
  phrase has the page's language inside the English words of About. On a phone, a real touch tap
  and Enter on the menu's Play Online each open a new tab, shut the menu and give the button the
  focus, with no focus ring after a tap. Every request to another site is answered by the test,
  whatever address the site is served at, so none asks the game or GitHub;
- **no sideways scroll** at 360, 390, 768, 1024, 1440 and 1920 px, on any page. What is inside
  About's one marked box, which can scroll and takes the focus, is let through; every other page
  has no such box;
- **the policy in force** (`csp.spec.ts`): on every page the two `<meta>` tags come before
  anything the page loads; an inline script, an inline style and a `style` attribute that the test
  adds are each refused; and a click on Play Online sends the site's origin, while another link that
  leaves the site sends nothing;
- **visit statistics** (`analytics.spec.ts`), with stand-ins for `/analytics.json` and for Rybbit:
  off, nothing is added, asked of anyone else or said; an answer that cannot be used is one warning;
  up, one script is added after `load`, with the id, the Credits say so and a moved visitor keeps the
  referrer; a page prepared ahead of a visit asks for nothing until it is shown; refused, never
  answering, answering 500 or throwing, the page loads and its own controls work. No other test's
  pages ask the server's `/analytics.json`: each context is told `null`, so that an image set to a
  real Rybbit counts no test;
- **what a page says of itself:** its sharing tags, with `og:url` its canonical address and the
  picture answering as a JPEG; none on a 404 page; `robots.txt` naming the sitemap; Home's
  structured data, which parses and names Home;
- **the keyboard** (`keyboard.spec.ts`): on every page, at 1440 and 390 px, Tab reaches every
  link, button and focusable box once and in the page's order, each with the 2 px `--focus` ring,
  on screen and not covered, and Shift+Tab goes back; Enter on the skip link puts the next Tab
  inside `main`; the English pages once more with their scripts refused;
- **reduced motion** (`motion.spec.ts`): with it asked for, nothing on any page has a transition
  or an animation and a screenshot's tile does not lift; without it the tile lifts, so the test
  cannot pass for nothing;
- **for a screen reader** (`semantics.spec.ts`): every list with no markers says it is a list, How
  to play's numbers are hidden, and the viewer's caption is its picture's only text.

**Other browsers, by hand.** `BROWSERS=firefox,webkit` adds Playwright's Firefox and WebKit to the
run, without the accessibility and size specs; the tests that need Chromium's touch input, its
counters or its sub-pixel layout skip themselves there and say why. CI runs Chromium alone.

### 13.3 After the build

- `tools/check_links.mjs` walks `dist/`: every internal link and `#anchor` resolves, every page has
  its other-language twin (the 404 pages excepted), every picture exists, and no page has inline
  code or a `data:` address ([§12](#12-security-and-privacy)). A link opens a new tab if and only if
  it leaves the site and downloads no file: it then has `target="_blank"`, `rel="noopener"` and the
  hidden phrase in the page's language, and any other link has no target and no phrase. An address
  leaves the site when it is an `http(s)` address, protocol-relative ones included, on another
  origin than the page's own, which the page's canonical link says (a 404 page has none, so every
  `http(s)` address there leaves it); a path, `mailto:` and `tel:` do not. The header and the footer
  decide with the same function (`src/data/new-tab.ts`), so the pages and the check cannot
  disagree. A download is a link with `data-file`, which must name the file its address ends in.
  A malformed address is reported with the page and the link, not left to crash the check: an `href`
  that cannot be read, a file name or an address of the site with a `%` that is not an escape, and
  a canonical link that is not an absolute `http(s)` address.
- The same check reads each page's head: one policy `<meta>` with the site's policy and one
  referrer `<meta>`, neither after anything the page loads; on a page with an address of its own,
  each sharing tag once, the locales of its language, and a sharing picture that is a file of the
  build, under the base path, on the page's origin; on a 404 page, no sharing tag. Structured data
  must parse as JSON, and `robots.txt` must let every crawler in and name a sitemap of the build.
- `tools/check_downloads.mjs` (`npm run check:downloads`) reads the built Downloads pages, or a
  running site's, asks GitHub for the latest release of each client, and checks every download
  link: its file's name, address, size and digest, and that the file answers. It needs the
  network, so it is a command of its own, not a part of the build; CI runs it on `dist/` and
  against the container. It prints every file of both releases. It ends with 20 when a link or a
  file is wrong (a file that is gone, or of another length), and with another code when it could
  not check, so that the daily refresh tells the two apart ([§14.6](#146-ci-and-automation)).
- `tools/check_budgets.mjs` (run by `npm run build`): the size budgets of
  [§11](#11-search-engines-sharing-and-speed) for a page's HTML, CSS and JavaScript and for each
  clip. The pictures a page loads are counted in a browser ([§13.2](#132-in-the-browser-playwright)).

### 13.4 The image

In CI, on every pull request ([§14.6](#146-ci-and-automation)):

- the image builds, and `caddy validate` passes on its Caddyfile inside it;
- `docker compose up` starts it, and a smoke script (`tools/smoke.mjs`, as the browser client has)
  checks that every page answers 200 in both languages, a missing page answers 404 with the right
  language's page (`/nope` with the Romanian `404.html`, `/en/nope` with the English
  `/en/404/index.html`, both `noindex`), the headers of [§12](#12-security-and-privacy) are there and
  each page's own `<meta>` tags say the same, the hashed assets are cached for a year and the pages
  are not, `robots.txt` and the sharing pictures are served, and the pages the pictures are taken
  from are not in the image;
- the browser tests run once more against the container, not just `astro preview`;
- **the container with statistics on,** and then **with a wrong setting:** started again with the two
  variables, `/analytics.json` answers them, and the smoke script and the statistics tests run
  against it; started with an `http://` address, it still starts, answers `"invalid"` and sends the
  policy without Rybbit;
- **the image behind another Caddy:** a stock Caddy with the lines of
  `deploy/examples/ewhist.caddy` passes requests to the container, and the smoke script runs
  through it, so the headers, the caching, the compression and both 404 pages are seen to arrive
  whole, with no `Server` and no `Via` header;
- **a strict build with GitHub out of reach must fail** (`RELEASES_STRICT=1`, with
  `RELEASES_API_URL` pointed at a closed port): an image is never published from fallback data;
- the image stays under its size budget (Caddy and the pages: 80 MB), summed from its layers as the
  browser client does.

### 13.5 Comparing with the mock-up

`tests/look/` is a Playwright project, run only when asked (`npm run shots`). It takes each page in
both languages at 1440 px and at 390 px (twice the density), full height, plus the six moments the
mock-up has (the viewer open, wide and on a phone; the language menu open; the phone menu open;
Downloads with Linux and with macOS picked), into `build/shots/<phase>/` (`phase-2` and so on), with
the mock-up's names: `<page>` below is such a name, `en-home`, `ro-downloads-phone` and the like.
It also takes what the mock-up has no picture of, which stands alone: Downloads with the Linux list
open, the pages with no script, Screenshots with a filter picked, and a clip playing and paused.
`tools/pair_shots.py` (Pillow) puts each picture beside the mock-up's of the same name, labelled
"site" and "mock-up", as `build/shots/<phase>/compare-<page>.png`. Like the other browser tests, it
starts each page with the pick for its language stored, so the language script doesn't move it.
It also takes every page and both 404 pages, in both languages, at 360, 390, 768, 1024, 1440 and
1920 px, into `build/shots/<phase>/widths/`, for a look at the widths the mock-up has no picture
of.

`build/` is git-ignored: the comparisons are for the owner's review, not the repository.

---

## 14. Building, running and deploying

### 14.1 Scripts

| Command | Does |
|---|---|
| `npm ci` | Installs the exact versions |
| `npm run dev` | The dev server at `http://localhost:4321` |
| `npm run check` | `astro check`: types in `.astro` and `.ts` |
| `npm run build` | `astro build` into `dist/`, then the link check and the budgets. The script sets `UV_THREADPOOL_SIZE=2` and `VIPS_CONCURRENCY=1`: Astro's image step otherwise runs as many tasks at once as there are cores |
| `npm run preview` | Serves `dist/` |
| `npm test` | Vitest |
| `npm run e2e` | Runs the build, then Playwright's e2e tests |
| `npm run shots` | The comparison pictures and their pairs ([§13.5](#135-comparing-with-the-mock-up)) |
| `node tools/make_og.mjs` | Draws the two sharing pictures into `public/og/` ([§9.4](#94-fonts-icons-and-images-made-for-the-site)). It starts and stops the dev server, and refuses to run if something already answers on its port |
| `npm run releases:update` | Refreshes `releases.fallback.json` |
| `npm run check:downloads` | Checks the built Downloads pages' files against GitHub ([§13.3](#133-after-the-build)) |
| `docker compose --profile dev up dev` | The dev server in a container, at `http://127.0.0.1:4321`, reloading as files change |
| `docker compose build site` then `docker compose up site` | The image built from this checkout, at `http://127.0.0.1:8000` |

On the owner's machine, under `nice` and with few workers, as `CLAUDE.md` says. The build's two
settings are in the script itself, so no one has to remember them.

**Every build needs a `SITE_URL`.** Without `site`, `@astrojs/sitemap` skips itself and there are no
absolute canonical or `hreflang` URLs, so the language script finds no twin
([§7.3](#73-picking-the-language-by-location)). Each build gets its own:

| Build | `SITE_URL` | `BASE_PATH` | Set by |
|---|---|---|---|
| `npm run dev`, `build`, `preview`, `e2e` and `shots`, on a machine and in CI's `build` job | `http://localhost:4321` | `/` | the npm scripts, unless the variable is already set |
| The image built from compose, and CI's `docker` job | `http://127.0.0.1:8000` | `/` | the compose file's build argument |
| The published image | `https://ewhist.ro`, the repository variable `SITE_URL` | `/` | the `publish` job and the daily refresh |
| The image with no argument | none | | the Dockerfile fails |

**Where the check lives:** `astro.config.mjs` throws when `SITE_URL` is unset, so a bare `astro
build` fails, and the Dockerfile tests its build argument (`test -n "$SITE_URL"`) before it runs
`npm run build`, because the npm scripts' local default would otherwise quietly fill an empty one.

### 14.2 Versions, tags and the changelog

As the server and the browser client do:

- **`package.json`'s `version` is the site's.** It was `0.x` while the plan was built, and became
  `1.0.0` for the release ([§15](#15-phases)).
- **Each release is a tag on `master`,** `v1.0.0` and so on, and the tag must be the version in
  `package.json`: CI checks it, as the browser client's does.
- **The image has no address of its own:** its `SITE_URL` build argument
  has no default and the Dockerfile fails without it ([§14.1](#141-scripts)), and the canonical
  links, `hreflang`, the sitemap and the sharing tags are built from it. So the `publish` job runs
  only when the repository variable `SITE_URL` is set, as it is since phase 7, to
  `https://ewhist.ro` ([§14.6](#146-ci-and-automation)). A tag publishes the image to
  `ghcr.io/conectionist/romanian_whist_site`, as `1.0.0` and `1.0` (the version and `major.minor`);
  each push to `master` publishes `latest`; every build is also `sha-<commit>`. The VPS follows
  the newest `major.minor`, so a patch release and a refreshed image reach it with the same two
  commands. Nothing follows `latest`: it is there to be tried before a release, as it was the first time, when the
  server ran it before `v1.0.0` was tagged. An image is tested before it is pushed: the `publish`
  job runs it, with the smoke script and the check of the downloads.
- **`CHANGELOG.md`** starts at `1.0.0`, in the clients' style: a section per version, with
  "Added", "Changed" and "Fixed", written for visitors. CI fails a run whose version has no
  section.
- The footer shows the version, with the build's short commit in its `title` (M11).

### 14.3 Docker

**The image** (`Dockerfile`), in two stages, as the browser client's:

1. **Build:** `node:26.14.0-trixie-slim` (Debian, not Alpine, as the browser client chose for its
   tools' glibc binaries); `npm ci` with npm's cache mounted; then `npm run build` **under
   `nice -n 19`, with `UV_THREADPOOL_SIZE=2` and `VIPS_CONCURRENCY=1` set in the Dockerfile too**,
   as the browser client's runs its build under `nice`: the image step must not take every core of
   a machine someone is using. The build reads the release data from GitHub
   ([§8](#8-release-data)), with the token passed as a BuildKit secret (`--secret
   id=github_token`), never a build argument or a layer; without it the build asks GitHub with no
   token, and with no network it uses the fallback and says so. A build argument,
   `RELEASES_REFRESH`, sits just above the build's step: CI gives it a new value on each run, so a
   cached layer never keeps an older release. `RELEASES_STRICT` is a build argument too, which the
   `publish` job and the daily refresh set to 1, so that a published image never carries fallback
   data unnoticed, and so is `RELEASES_API_URL`, which lets CI put GitHub out of reach.
   **`SITE_URL` is a build argument with no default**: the Dockerfile
   fails without it, since the image has no address of its own
   ([§14.1](#141-scripts), [§14.2](#142-versions-tags-and-the-changelog)). `BASE_PATH` is one too,
   `/` by default. The commit is a build argument too, as the browser
   client's `WHIST_WEB_COMMIT` is, since the build context has no git history.
2. **Serve:** `caddy:2.11.9-alpine`, with `deploy/Caddyfile` and `dist/` in `/srv`, the licence in
   `/usr/share/licenses/`, OCI labels (title, source, licence `AGPL-3.0-or-later`), and
   `caddy validate` run at build time.

**The Caddyfile** (`deploy/Caddyfile`), modelled on the browser client's:

- `{$SITE_ADDRESS::80}`: a domain name gets HTTPS by itself; `:80` serves plain HTTP;
- `file_server` from `/srv`, `encode zstd gzip`, hidden dotfiles;
- the headers of [§12](#12-security-and-privacy), written once as a snippet and imported where the
  pages are served and again in `handle_errors`, so error pages carry them too, as the browser
  client's Caddyfile does;
- caching: Astro's hashed files (`/_astro/*`) for a year, `immutable`; the pages `no-cache`;
  everything else an hour; only on successful answers;
- a missing page: `/en/404/index.html` under `/en/`, else `/404.html`, both with status 404
  ([§6.6](#66-the-404-pages)).

**`compose.yaml`**, at the root, for this machine:

- **`site`:** built from this checkout with `SITE_URL=http://127.0.0.1:8000`, `ports:
  ["127.0.0.1:8000:80"]`, `SITE_ADDRESS=:80`, hardened as the browser client's (`read_only`,
  `tmpfs: [/tmp]`, `cap_drop: [ALL]`, `no-new-privileges`);
- **`dev`,** in the `dev` profile: `node:26.14.0-trixie-slim` running `npm ci && npm run dev --
  --host 0.0.0.0`, with the checkout mounted and `node_modules` in a named volume, at
  `127.0.0.1:4321`. Nothing but Docker is needed on the machine. **It runs as the host user,
  `user: "${UID:-1000}:${GID:-1000}"`,** so it leaves no root-owned files in the checkout (most
  shells don't export `UID`, so another user than 1000 exports `UID` and `GID`, or puts them in
  `.env`). Phase 1 makes sure that user can write to the `node_modules` volume and to npm's cache,
  and writes down how.

**`deploy/docker-compose.yml`**, for the VPS: the published image at the tag `.env` names
(`SITE_TAG`, refusing to start without it), `restart: unless-stopped`, the same hardening, no
volume, and log rotation. **`deploy/.env.example`** names the settings. **On the owner's VPS the
game's Caddy already holds ports 80 and 443** (a Caddy with CrowdSec, from Docker Compose), and it
runs on the machine's own network, not on a Docker network: it reaches the game's server at
`127.0.0.1:8080` (seen on the server, 2026-12-08). So the site's container listens on the loopback
address too, `127.0.0.1:8081` unless `SITE_LISTEN` says otherwise, where only that Caddy reaches
it. The game's Caddy answers for `ewhist.ro`, holds its certificate and passes each request there;
the site's own Caddy serves the pages on plain HTTP (`SITE_ADDRESS` is `:80`), with their headers,
their caching and their 404 pages, and needs no right to bind a low port. The block for the game's
Caddyfile is the owner's and outside this repository; the lines it needs are in
`deploy/examples/ewhist.caddy`, and CI runs the image behind a second Caddy with them
([§13.4](#134-the-image)).

**It was put on the VPS in phase 7** (D3). Updating it is two commands in the site's folder, which
the owner runs: `docker compose pull`, then `docker compose up -d`.

### 14.4 Hosting

**The owner's VPS, behind Caddy, at `https://ewhist.ro/`** (D2 and D3, decided by the owner on
2026-12-08, the day the owner bought the domain), from the Docker image and
`deploy/docker-compose.yml` ([§14.3](#143-docker)). `www.ewhist.ro` leads to it. The site is at the root of its
host, so `BASE_PATH` is `/`, Caddy sends the headers of [§12](#12-security-and-privacy), each
language has its own 404 page ([§6.6](#66-the-404-pages)), and crawlers read `robots.txt`
([§11](#11-search-engines-sharing-and-speed)).

**GitHub Pages is not used.** The plan first had the site on Pages until the VPS took it, with a
build of redirects left on Pages afterwards. With the domain and the server ready, that would
have been a second address to set up, to verify with the search engines, to link to from the
other repositories and then to redirect, for nothing. Phase 7 took out what was only for Pages:
the second build (`npm run build:pages`, `tools/pages.mjs`), its browser tests, `deploy.yml`, and
the rule that sent a missing English address to the English 404 page. `BASE_PATH` stays a
setting, with its unit tests, for whoever serves the site under a path; no browser test opens such
a build any more ([§19](#19-left-to-do)).

**The game is at the same domain since 2026-12-08, the day of the release** (D25, decided by the
owner that day). It was work on the server, not here, and it is written down because the site's
links follow it:

- **`online.ewhist.ro` is the game's one address.** A visit to it with no language asked for uses
  the one the visitor chose before, or asks on a first visit.
- **Four short names lead to it:** `play.ewhist.ro` and `game.ewhist.ro` to
  `online.ewhist.ro/?lang=en`, and `joaca.ewhist.ro` and `joc.ewhist.ro` to
  `online.ewhist.ro/?lang=ro`. They only redirect. A browser keeps what the game stores (the
  player's name, the language, the token of a game in progress) for one host, so four hosts that
  each served the game would each have their own.
- **The game needed no change for it:** the browser client reads `?lang=` before the choice it has
  kept, and does not keep what the address asked for.
- **`whist.akdscloud.eu` leads to `online.ewhist.ro`,** with the path kept. The game had no players
  but the owner, so nothing kept in a browser was lost that matters.
- **The site's Play Online links carry the page's language:** `online.ewhist.ro/?lang=ro` from a
  Romanian page and `?lang=en` from an English one, straight to the game and not through a short
  name. `src/data/links.ts` has an address for each language.

### 14.5 Branches

See [§15.1](#151-branches-and-tags): a branch off `master`. While the plan was built it was
`master`, then the feature branch, then one branch per phase.

### 14.6 CI and automation

Modelled on the browser client's workflow.

**`.github/workflows/ci.yml`**: on pull requests, on pushes to `master`, on version tags
(`v*.*.*`), and by hand; `paths-ignore` for
`**/*.md` (the site's text is in TypeScript, so no page is written in Markdown).

- `permissions: contents: read`; `concurrency` that cancels a pull request's older run but never
  one on `master`; `timeout-minutes` on every job.
- **`build`:** Node 26 with npm's cache; `npm ci`; `npm audit --omit=dev`; `npm run check`,
  `npm test`, `npm run build` (link check and budgets included); Playwright's Chromium, then the
  e2e tests; on failure, the report as an artifact; the built `dist/` as an artifact, so a pull
  request's site can be downloaded and looked at.
- **`docker`:** a tag must be `package.json`'s version, and `CHANGELOG.md` must have that
  version's section; the compose files pass `docker compose config`; the image builds with a
  local `SITE_URL` (with Buildx and the Actions cache); then [§13.4](#134-the-image): compose up,
  the smoke script, the browser tests against the container, the image behind another Caddy, the
  strict build that must fail, the size budget; the logs on failure.
- **`publish`:** after both, on a push to `master` or a tag, or a manual run that asks for it, never
  a pull request, and **only when the repository variable `SITE_URL` is set**, as it is since
  phase 7: the image to `ghcr.io/conectionist/romanian_whist_site`, built strictly with that
  variable as its `SITE_URL`, with `docker/metadata-action`'s tags (`latest` from `master`, the
  version and `major.minor` from a tag, `sha-<commit>`), with `packages: write`. It builds the
  image, runs it with the smoke script and the check of the downloads, and pushes that same
  build. The `docker` job builds the image with a local address, to test it.

**The daily refresh of the release data** ([§8](#8-release-data)) is
`.github/workflows/refresh.yml`, which is set to run once a day, at 03:17 UTC, and runs by hand:

- it takes the code of the newest version tag, runs the image published for it, and checks that
  image's Downloads pages against GitHub with `tools/check_downloads.mjs`. It asks the published
  image and not the live site, so it needs nothing of the server;
- when a client has released since, or when it is asked to, it builds that tag's image again,
  **strictly**, tests it as the `publish` job does, and publishes it under the same version. A
  build that cannot read whole data publishes nothing, and the server keeps the image it has;
- its summary names both releases, with every file;
- **the owner updates the server by hand** (decided by the owner, 2026-12-08): `docker compose pull`
  and `docker compose up -d` in the site's folder. Nothing on the server does it. When the
  published image is current, the job looks at the live site, and fails when that is behind the
  image, so that GitHub writes to the owner. The server's CrowdSec lets GitHub's runners through,
  so the step stays;
- a step that cannot do its work fails the run: a version tag that cannot be read, an image that
  cannot be pulled and a check that could not be made are errors, never "nothing to do";
- it shares a queue with the `publish` job, so that neither moves a version's tag under the other.

**The schedule has not fired yet** ([§19](#19-left-to-do)): run by hand the job does all of the
above, and the first run it was due to make by itself, on 2026-12-09, did not happen. GitHub also
turns a scheduled workflow off after 60 days with no activity in the repository
([§16](#16-risks)); the Actions tab then has a button that turns it on again.

**`.github/dependabot.yml`**: npm, GitHub Actions, Docker (the two base images in the `Dockerfile`)
and docker-compose, monthly, each grouped into one pull request, as the terminal client does for its
actions. Dependabot's `docker` ecosystem reads Dockerfiles only, so the `docker-compose` one is what
keeps `compose.yaml`'s dev image (`node:26.14.0-trixie-slim`) from drifting from the Dockerfile's.
It ignores TypeScript 7 while the exception of [§3.1](#31-always-the-latest-versions) stands.

**Dependabot reads its configuration only from the default branch, `master`.** So the file went
to `master` by a small pull request of its own, at the start of phase 1, with `target-branch:
site/v1`, which made its pull requests go against the feature branch. Once the feature branch was
merged into `master`, a second small pull request (#20) took `target-branch` out, so the updates
go to `master`.

---

## 15. Phases

Each phase has a branch and a pull request. Its outcome is written under it when it closes: what was
built, what the owner decided, and where the build departed from this plan. What it leaves open
also goes into [§19](#19-left-to-do), the one list of what is left to do. Sizes are relative: S,
M, L.

### 15.1 Branches and tags

**Since the release, work goes on a branch off `master`, `site/<name>`, PR'd against `master`,
and each release is a tag** (`CLAUDE.md` says the same). While the plan was built, the branches
were stacked, as in the desktop client's redesign (D12, decided by the owner):

```
master ─── site/v1 (the feature branch) ─┬─ site/phase-1-base
                                          ├─ site/phase-2-home
                                          └─ …
```

- **Phase 0,** this plan and the mock-up, was merged into `master` directly, so that the feature
  branch and every phase started from them.
- **The feature branch, `site/v1`,** was made from `master` once phase 0 was merged (D21).
- **Each phase's branch** came off the feature branch, `site/phase-N-<name>`, and its pull request
  was **against the feature branch, never `master`**. A finished phase was merged into the feature
  branch with a merge commit.
- **With every phase's code in,** the feature branch was merged into `master` by a pull request of
  its own (#18) at version `1.0.0`, and `master` was tagged `v1.0.0`
  ([§14.2](#142-versions-tags-and-the-changelog)).

### 15.2 How each phase runs

Set by the owner on 2026-11-26. `CLAUDE.md` holds the same steps, for the agent running them.
While the plan was built, "`master`" below was the feature branch.

1. **Planning.** The phase starts in plan mode, with the main agent on opus at high or extra-high
   effort (fable, when the subscription offers it). It reads this plan, the phase's part of the
   mock-up and the code so far, checks for newer versions ([§3.1](#31-always-the-latest-versions)),
   and writes the phase's detailed plan: the files, the order, the tests, and its answers to any
   open decision. The owner approves it before anything is written.
2. **Implementation.** A sub-agent on sonnet at extra-high effort builds the approved plan on the
   phase branch, commits, and runs the checks and tests (under `nice`, as `CLAUDE.md` says). The
   main agent checks the result against the plan and the mock-up.
3. **The pull request.** The main agent opens it against `master`, with the comparison
   pictures ([§13.5](#135-comparing-with-the-mock-up)) for a visual phase.
4. **The code review.** A separate sub-agent on opus at extra-high effort, which **starts cold**: a
   fresh agent, never a fork, with none of the main agent's or the implementer's context,
   read-only. Its prompt holds only the repository, the phase branch and `master`, the
   phase's requirements as they stand on `master`, `CLAUDE.md`, and the rating scales.
   The phase's outcome is not written yet, so it can't read anyone's account of the work.
5. **The findings.** Each is rated 1 to 5 for **severity** (cosmetic 1, an edge case 3, a broken
   page or a wrong download 5) and for **fix complexity** (a line or two 1, a new test 3, a
   redesign 5). The main agent puts them in a table, checks each one against the code, and
   recommends, for each: **fix now**, **defer** (written in this plan as later work) or **open a
   GitHub issue**, with the order of the fixes.
6. **The owner decides.** Nothing is fixed before that.
7. **The fixes** are made by the same sonnet implementer (a new one on sonnet at extra-high effort
   if it is gone), then the checks, the tests and CI run again.
8. **Another round?** After each round of fixes, the main agent says whether it recommends another
   review, and why: for complex fixes, or ones that touched much, it usually does. Another round is
   run the same way, by a fresh opus reviewer at extra-high effort, of the fix commits. The owner
   decides.
9. **The outcome** is written under the phase in this plan, with the pictures linked in the closing
   message. In the same commit, [§19](#19-left-to-do) is brought up to date: what the phase leaves
   open is added, and what it settled is taken out.
10. **The merge.** The main agent asks the owner first, then merges the phase's pull request into
   `master`.

### Phase 0: the mock-up and the plan — S ✅ COMPLETE

- **Work:** the mock-up on a design canvas, approved by the owner; its export into
  `docs/site-mockup/` (static pages in both languages, full-page pictures wide and on a phone, the
  canvas's files and pictures, the export tool); this plan; `CLAUDE.md`, `README.md` and
  `.gitignore`.
- **Done when:** the owner has the plan, and its pull request is merged into `master`.

**Outcome** (branch `claude/happy-wozniak-2x27tk`, PR #1, merged into `master` with a merge commit):

- **The owner's choices on the canvas:** Downloads grouped by client rather than by operating
  system; the card fan from 10 to Ace; `https://whist.akdscloud.eu` for Play Online; phone layouts
  for every page.
- **The owner's decisions on the plan:**
  - Astro, TypeScript and plain CSS, static, with no backend of its own;
  - the latest versions of everything;
  - Docker with Docker Compose, GitHub Pages until the VPS;
  - stacked branches with tags;
  - the way each phase runs ([§15.2](#152-how-each-phase-runs));
  - Romanian as the default language, picked by the visitor's location;
  - "Whist" as the Romanian name;
  - macOS labelled experimental, with its real requirements;
  - Android shown only as coming;
  - the browser client's words for computer players.
- **Two cold reviews,** each by a fresh opus agent at extra-high effort:
  - the first, of the whole PR, found 27 problems, none above severity 4. 22 were fixed as
    recommended; the owner decided the other 5 (the macOS text, Android, the Romanian word for
    computer players, the language redirect, and the issues in the client repositories);
  - the second, of the fix commits, found 24, none above severity 3. All were fixed, one (the
    words for computer players) as the owner decided.

  The owner chose no third review.
- **Fixes** were made by a sonnet implementer at extra-high effort for the plan, `CLAUDE.md` and
  the README, and by the main agent for the mock-up and its export.
- **Outside this repository:** the first review found that both clients' macOS builds need Apple
  Silicon and macOS 26, and the terminal's Linux build Ubuntu 24.04. Issues
  `conectionist/romanian_whist_desktop#64` and `conectionist/romanian_whist_terminal#55` were
  opened for them.
- **Where the work departed from the workflow:** this outcome's first draft was written before the
  first review, which the first review caught; it was taken out and written again here, after both.

### Phase 1: the base — M ✅ COMPLETE

- **Work:**
  - **first, a small pull request of its own, against `master`:** `.github/dependabot.yml`, with
    `target-branch: site/v1`, TypeScript 7 ignored and the docker-compose ecosystem
    ([§14.6](#146-ci-and-automation)), because Dependabot reads its configuration only from
    `master`;
  - the versions checked and updated ([§3.1](#31-always-the-latest-versions));
  - the Astro project: `package.json` (version `0.1.0`) with exact versions and the scripts of
    [§14.1](#141-scripts) (the build capped with `UV_THREADPOOL_SIZE=2` and `VIPS_CONCURRENCY=1`,
    and a `SITE_URL` for every build), `tsconfig.json`, `astro.config.mjs` (site, base, i18n with
    Romanian the unprefixed default,
    sitemap, `inlineStylesheets: 'never'`, `vite.build.assetsInlineLimit: 0`), with the `dist/`
    check confirming that nothing is inlined;
  - Docker: the `Dockerfile`, `deploy/Caddyfile`, `compose.yaml` with `site` and `dev`,
    `deploy/docker-compose.yml` and `.env.example`, `.dockerignore` ([§14.3](#143-docker));
  - `.github/`: CI with its three jobs, the `publish` job waiting for the `SITE_URL` variable,
    `deploy.yml` turned off until phase 7;
  - `tokens.css` and `global.css` ([§5](#5-the-look-tokens-and-parts)), the fonts, the felt, with
    the pixels behind each text token measured on the real page; a lighter foot stop for the gold
    headings **proposed to the owner** and written as an M-row once accepted
    ([§5.1](#51-colours)); the text tokens that fail handed to phase 2 with their figures;
  - `Base.astro`, the header (logo, links, current page, the language menu, the Menu button and its
    list), the footer, the skip link, `Icon`, `Ornament`, `Button`, `Panel`;
  - the i18n machinery and both dictionaries with the header's, footer's and metadata's text;
  - the language choice by time zone ([§7.3](#73-picking-the-language-by-location)): the pure
    decision, the blocking script, and the way it is built as a file, written down in the outcome;
  - the eight routes, Romanian at the root and English under `/en/`, each with its title and an
    empty body, and the two 404 pages;
  - `import_assets.py` and the imported assets; the favicon set;
  - the tests: Vitest with the dictionary, `localizedPath`, OS-detection and language-choice tests;
    Playwright with the header's tests, the time-zone landing tests, the English 404 test, axe
    (incomplete results counted, the pixel check and the gold-heading check) and the
    no-inline-code check; the look project and `pair_shots.py`; `check_links.mjs`; the
    smoke script;
  - the README's "Building and running" section, with and without Docker.
- **Done when:**
  - CI is green on the pull request, the `docker` job included;
  - every route answers in both languages, from `npm run dev`, from the dev container and from the
    image, and the language menu goes between them, with and without JavaScript;
  - a visitor with the time zone `America/New_York` who lands on `/` ends on `/en/`, and one with
    `Europe/Bucharest` stays; a stored pick wins; the page has no inline script, style or `data:`
    address;
  - the owner has the measured contrast of the gold headings and the proposed foot stop;
  - the comparisons of the header and footer (the top and foot of each page) are linked, wide and
    on a phone, with the language menu and the phone menu open;
  - the owner approves.

**Outcome** (branch `site/phase-1-base`, PR #3, merged into `site/v1` with a merge commit; the
Dependabot file by PR #2, merged into `master`):

- **Built as listed,** with these additions: the two 404 pages are whole (the ornament, the title,
  one line and the gold button to Home), not left for phase 6, since they are where `Ornament` and
  `Button` are first seen and tested; `Panel` is written and first used in phase 2. The image is
  about 67 MB of its 80 MB budget.
- **The owner's decisions:**
  - the gold headings' foot stop becomes `#d6ab52` (M17): the mock-up's `#b98a33` measured 2.18:1
    on the lightest felt behind a title on the real page, and the new value 3.17:1 at its lowest;
  - the three text tokens that fail on a phone (`--ink-faint`, `--ink-soft`, `--ink-muted`) are
    decided in phase 2, on Home's real text ([Phase 2](#phase-2-home--m--complete));
  - the text the mock-up doesn't have is accepted as proposed: each page's description, the skip
    link, the 404 pages' line and button, and the version in the footer's last line, with the
    commit in its `title` (M11);
  - the actions are pinned by major tag and CI's Node by its major version
    ([§3.1](#31-always-the-latest-versions));
  - a second build, with GitHub Pages' base path, is made and tested now (`npm run build:pages`),
    so that a base-path mistake shows before phase 7;
  - for this phase only, the implementer ran on Fable 5.2 at medium effort and the reviewers on
    Fable 5.2 at high effort. [§15.2](#152-how-each-phase-runs) is unchanged.
- **Astro 7 against what this plan assumed** ([§16](#16-risks)):
  - i18n with Romanian unprefixed, `build.inlineStylesheets: 'never'` and
    `vite.build.assetsInlineLimit: 0` work as assumed: no stylesheet and no script is inlined, which
    the check over `dist/` and a browser test confirm;
  - `src/pages/en/404.astro` is built as `dist/en/404/index.html`, which Astro doesn't document; the
    Caddyfile and the smoke script follow it;
  - the sitemap pairs the two languages and leaves the 404 pages out by itself. It writes no
    `x-default`; that is only in each page's `<head>`;
  - `compressHTML` now defaults to `'jsx'`, which drops the space between two inline elements
    unless it is written as `{" "}`;
  - `import.meta.env.BASE_URL` ends in a slash when `trailingSlash` says so, not when `base` does,
    so the site sets `trailingSlash: 'always'` with `build.format: 'directory'`;
  - Astro 7 puts `dev` and `preview` in the background when it detects a coding agent, so the
    Playwright configurations and CI start them with `--ignore-lock`.
- **How the language script is built** ([§7.3](#73-picking-the-language-by-location)): a small
  integration, `integrations/language-script.mjs`, calls Vite's own `build()` in library mode on
  `src/scripts/language-redirect.ts` (`formats: ['iife']`, minified, `write: false`, no
  configuration file), names the result by its content, `_astro/language.<hash>.js`, and writes it
  into the output when the build is done. `Base.astro` gets that name from a virtual module and
  loads the file with a plain `<script src>` after the `hreflang` links. In dev a middleware serves
  the script, built on each request. `vite` is a direct dependency for this.
- **Where the build departed from this plan:**
  - `tools/astro.mjs` runs Astro for every npm script, so the build's two caps and the three
    variables are set in one place and in any shell;
  - `fonts.css` is hand-written `@font-face` rules over the `@fontsource` files, WOFF2 only: the
    packages' stylesheets for one subset have no `unicode-range`, so Latin Extended would be
    fetched on every page;
  - the time zones: `Europe/Tiraspol` counts as Moldova, and `GMT`, `UCT`, `Zulu`, `Universal` and
    `Greenwich` count as "can't tell", like `UTC`;
  - a crawler is also any name that ends in `Bot` with a capital B;
  - a menu also closes when focus leaves it and when the page comes back from the browser's
    history, and a language opened with the middle button is a pick;
  - the language button's accessible name starts with its visible "EN" or "RO";
  - the footer's Rules link, `/about/#rules`, has no target until phase 5 builds About; the link
    check passes it from a named list until then;
  - the dev container gets its `node_modules` volume from a one-shot service, `dev-modules`, so
    nothing in the checkout ends up owned by root;
  - the browser tests' two servers have ports of their own (4391 and 4392), so they run while the
    dev server is up;
  - the asset import reads each file from the sibling repository's `origin/master`, not from its
    working tree; the four browser screenshots and the clips wait for phase 4, where they are used.
- **Two cold reviews,** each by a fresh agent, read-only:
  - the first, of the whole PR, found 20 problems, none above severity 4. 19 were fixed; the
    twentieth, the actions' and Node's pinning, stays as it is by the owner's decision. Two it
    could not confirm without running the code were real: a `node_modules` folder left owned by
    root by the dev container, and the 404 pages served uncompressed;
  - the second, of the fix commits, found 10, none above severity 2. Five were fixed in the code
    and three in this plan; one is written down as a known limit (the browser's own "Open link in
    new tab" keeps no language pick, [§7.3](#73-picking-the-language-by-location)); one waits for
    phase 8 (the Dockerfile's early `SITE_URL` check, which makes the install run again when the
    address differs).

  The owner chose no third review.
- **What CI caught that the owner's machine did not,** both in the first round of fixes: a dev
  server started through `npm` outlived its step and held its port, and a `docker compose down`
  for the dev container took the site's container with it. Both steps now stop only what they
  started, and check it.
- **The pictures** (`build/shots/phase-1/`): the header, the language menu and the phone menu
  match the mock-up to within a pixel or two of text. The footer is taller than the mock-up's,
  since each of its links is 44 px high (M14), and its last line has the version (M11). At
  1440 px the licences line runs about 11 px narrower than the mock-up's, with the same size and
  styles in both sources; the cause is not traced.
- **Left open:** the three text tokens (phase 2); `--gold-warm`, measured in phase 2; the
  Romanian Home's title, which starts 38 px higher than the mock-up's at 1440 px until phase 2
  builds the hero that centres it; the CSP
  `<meta>` and the size budgets (phase 6); `deploy.yml`, which GitHub can run only from `master`,
  so it is first tried in phase 7.

### Phase 2: Home — M ✅ COMPLETE

- **Work:**
  - **first, the three text tokens that fail on a phone.** Phase 1 measured each text colour on the
    site's felt wherever the mock-up puts text of that colour straight on the felt
    ([§5.1](#51-colours)). At 1440 px all pass but one place (`--ink-faint` at 4.48:1 on the
    Romanian Home). On a 390 px phone the glow sits behind more of the text, and three fail 4.5:1:

    | Token | Value | Lowest contrast | Where | A value that would reach 4.6:1 there |
    |---|---|---|---|---|
    | `--ink-faint` | `#b1bdae` | 3.67:1 | Home, "Android (soon)" in the row of clients | `#cad2c8` |
    | `--ink-soft` | `#c3cdbd` | 4.19:1 | Home's paragraph in the hero; About's paragraphs on the game | `#ced6c9` |
    | `--ink-muted` | `#b9c4b3` | 4.37:1 | Home's lines under the four features | `#bfc9b9` |

    The value that would fix `--ink-faint` is lighter than the other two are today, so the three
    are decided together. Phase 2 settles them with a smaller glow (M18, [§5.1](#51-colours)); the
    tokens keep their values;
  - [§6.2](#62-home): the hero with the card fan, the features, the framed screenshot per
    language, How to play, the platforms band; the page's phone layout; its text in both languages;
    its e2e and axe tests. The Romanian title is one line and the mock-up centres it against the
    card fan, so it starts 38 px lower at 1440 px than phase 1 left it.
- **Done when:** `compare-en-home`, `compare-ro-home` and their `-phone` are linked; no difference
  remains that the owner hasn't accepted; the owner approves.

**Outcome** (branch `site/phase-2-home`, PR #4, merged into `site/v1` with a merge commit):

- **Built as listed:**
  - `CardFan`, `FeatureList`, `HowToPlay` and `PlatformBand`, with Home's text in both languages and
    five new icons;
  - `Panel` is still unused: Home's two framed surfaces take the mock-up's own values. It is first
    used in phase 3;
  - the version is 0.2.0;
  - the image is about 65 MB of its 80 MB budget.
- **Versions** ([§3.1](#31-always-the-latest-versions)):
  - Node went from 26.13.1 to 26.14.0; everything else was already the latest;
  - TypeScript stays at 6.0.3, because `@astrojs/check` 0.9.12 accepts only `^5 || ^6`;
  - Dependabot had opened no pull request.
- **The owner's decisions:**
  - **The smaller glow (M18), over lighter text tokens.** Home's real text was measured at its
    natural height with `a11y.spec`'s pixel method, at 17 widths from 375 to 1920 px, in both
    languages.
    - The lowest contrast before M18:

      | Token | Lowest contrast | Where |
      |---|---|---|
      | `--ink-faint` | 3.52:1 | 600 px Romanian, the row of clients |
      | `--ink-soft` | 4.08:1 | 900 px English, the intro |
      | `--ink-muted` | 4.37:1 | 430 px Romanian |
      | `--ink-warm` | 4.44:1 | 430 px Romanian |
      | `--ink-faint` | 4.43:1 | 1440 px Romanian |

    - The failures ran from 375 to about 1150 px: below about 1116 px the hero is one column, near
      the glow's centre.
    - Lighter tokens would have needed `#ced6cc`, `#d5dcd1` and `#dce2d8`, and `#dcd3bd` for
      `--ink-warm`. They would also have made "Android (soon)" lighter than the clients beside it.
    - With M18 the lowest is 4.61:1 (`--ink-faint`, 500 px Romanian), and every width passes with
      0.1 to spare.
    - Even with no glow at all, the felt's texture leaves `--ink-faint` only 4.74:1 on a phone, so
      that margin can't grow much.
  - **The review's fixes as recommended, and no second review.**
  - **The comparison pictures on a private page,** linked from the PR, since `build/` is not
    committed.
- **What phase 1 left open, settled:**
  - **The Romanian title** starts at 166.6 px at 1440 px, where the mock-up's does: the hero
    centres its two columns.
  - **`--gold-warm` passes** with no change. "How to play"'s foot stop is 5.08:1 at its lowest at
    1440 px and 4.52:1 on a phone. The h1's foot stop (`#d6ab52`, M17) is 3.12:1 at its lowest, on
    a 390 px English page.
  - **The footer's 11 px was not the CSS.** The site and the mock-up were drawn in the same
    Chromium (158) with the same font files. Every text of Home then has the same position, width
    and number of lines in both, the licences line included (x 918.25 and 393.75 px wide at
    1440 px). So phase 1's narrower line came from the browser that took its pictures, most likely
    Playwright's Chromium 159. That could not be proved, because 159 can't be installed in the
    cloud container this phase ran in.
- **Where the build departed from this plan:**
  - the outline button, the platform chips and the ornament's diamonds draw their border outside
    their box, as the mock-up does. So the button is 57 px high, the chips 50 px high, and the
    diamonds 8 px across, like the mock-up's;
  - at 600 px and below, the card fan spans the screen (a negative gutter margin) and clips
    sideways (`overflow-x: clip`). At 360 px that cuts 1.9 px of the outer cards' corners, and the
    page doesn't scroll sideways. The sideways test skips only what a `clip` container cuts;
  - the features are one column up to 600 px, as [§10.2](#102-phones-and-narrow-windows) says. The
    mock-up's own CSS makes them two by two from 472 to 600 px;
  - the Android chip in the band has no fill, as in the mock-up. Its dashed border keeps
    `--soon-border` (alpha 0.45, the mock-up's 0.5), which is invisible on a 1 px dashed line;
  - links inside text get their 44 px target from one shared class, `.link-target`;
  - `a11y.spec` checks every page at 768 px too, where Home's hero is one column;
  - the look project measures:
    - every gold heading;
    - the site's own texts on the felt;
    - each section of the page against the mock-up drawn with the site's fonts (`sections.spec`).

    It also waits for lazy images, and `pair_shots.py` crops a close-up of each section.
- **The cloud container this phase ran in:**
  - Playwright's own Chromium couldn't be downloaded, so local browser runs used the preinstalled
    Chromium 158 through a configuration kept outside the repository. CI ran 159;
  - Docker Hub refused anonymous pulls (its rate limit), and containers don't trust the sandbox
    proxy's certificate. So the local image was built from a mirror's base images, with a scratch
    copy of the Dockerfile that adds the certificate;
  - the repository's Dockerfile is unchanged, and builds in CI.
- **One cold review,** by a fresh agent, read-only:
  - it found 10 problems, none above severity 2. Checking the pictures found 2 more: the look
    pictures were taken before the lazy screenshot loaded, and the ornament's diamonds were small;
  - 11 were fixed. One is written down as later work (below about 312 px,
    [Later](#later-when-there-is-a-reason)).

  The owner chose no second review.
- **The pictures** (`build/shots/phase-2/`, and the private page linked from PR #4):
  - every section of Home matches the mock-up to 0.2 px, in both languages, at 1440 and 390 px;
  - the differences are the agreed ones: the taller footer (M11, M14), the title's lighter foot
    (M17), and the smaller glow (M18). The glow leaves the felt a little darker below the hero's
    buttons on a phone.
- **Left open:**
  - the Rules links, `/about/#rules`, until phase 5;
  - [§5.5](#55-the-parts-every-page-uses) says every page has the ornament, but the mock-up's About
    and Screenshots have none, so phases 4 and 5 settle it;
  - JSON-LD, in phase 6.

### Phase 3: Downloads and the release data — M ✅ COMPLETE

- **Work:** [§8](#8-release-data) (the fetch, the mapping, the fallback, their tests,
  `releases:update`, the token as a secret in the image's build); [§6.3](#63-downloads): the four
  cards, the OS switch with its no-JavaScript fallback (starting on Linux for Linux, else Windows),
  the split button for the desktop client's two Linux files (M19), the macOS warning with its
  requirement, the Android card (robot and "Coming soon" only), the release facts, the notes, the
  motto band; the phone layout; tests. **The browser client's four screenshots**
  ([§9.2](#92-the-browser-screenshots)), since the Browser card shows one of them.
- **Done when:**
  - every download button is the right file of the latest release, checked against GitHub by a
    test that reads the built page;
  - on Linux the Desktop card's button downloads the AppImage, and its list has the AppImage, then
    the tarball;
  - picking macOS shows the warning and the "(experimental)" button, on both cards, with and
    without JavaScript;
  - a build with GitHub unreachable still produces the page, from the fallback, and says so;
  - `compare-en-downloads`, `compare-ro-downloads`, their `-phone`, `compare-en-downloads-linux`
    and `compare-en-downloads-macos` are linked;
  - the owner approves.

**Outcome** (branch `site/phase-3-downloads`, PR #5, merged into `site/v1` with a merge commit):

- **Built as listed:**
  - the release data: `release-fetch.ts`, `release-files.ts` (the table of [§8](#8-release-data)
    and the known-places check, which the tools read too) and `releases.ts`, with the fallback
    file, `npm run releases:update` and `npm run check:downloads`;
  - the page: `DownloadCard`, `OsSwitch`, `ReleaseFacts`, `SplitButton` and `MottoBand`, five new
    icons, and `Panel`, used here for the first time;
  - the browser client's four screenshots, 3.5 MB together;
  - the version is 0.3.0;
  - the image is about 67 MB of its 80 MB budget.
- **Versions** ([§3.1](#31-always-the-latest-versions)):
  - everything was already the latest, so there was no update commit;
  - TypeScript stays at 6.0.3, because `@astrojs/check` 0.9.12 accepts only `^5 || ^6`;
  - Dependabot had opened no pull request.
- **The owner's decisions:**
  - **The Linux split button (M19, D24).** The desktop client released v2.3.0 on the day the
    phase started, with an AppImage that its README lists first. The gold button downloads the
    AppImage, and an arrow at its end lists the AppImage, then the tarball. A file picked from the
    list is downloaded, and the card then shows that file's own File, SHA-256 and Start lines.
    The arrow shows only where a system has two files.
  - **The browser client's four screenshots in this phase,** not in phase 4.
  - **Without JavaScript,** each file is a panel of its own, with its gold button, under a thin
    line. The two Linux buttons name their format after a dot: "Download for Linux · Tarball
    (.tar.gz)".
  - **SHA-256** is a row of its own under File, and the size follows the file's name.
  - **A system whose file is missing** shows only the "Download from GitHub" button: no File,
    SHA-256 or Start line, since the page can't know which file the visitor will take.
  - **The Android card's card back** stays 52 × 150 px, as the mock-up draws it. Its picture has
    no proportions of its own, and its true shape would be 52 × 75 px.
  - **The review's fixes, all ten, and no second review.**
  - **The comparison pictures on a private page,** linked from the PR.
- **How the page is drawn once** ([§6.3](#63-downloads)): the script that runs before the first
  paint puts `data-os` on `<html>`, and the stylesheet shows the switch and one panel from it.
  `@media (scripting: enabled)` was the other way, and was not taken: it stays true under a script
  blocker, which would leave a visitor with one file and a switch that does nothing.
- **Where the build departed from this plan:**
  - the cards' gold buttons have a 26 px radius, not 999 px. A one-line label looks the same, and
    a label that wraps on a phone keeps its corners;
  - `Panel` does not clip the cards, so the split button's list is never cut. Each picture rounds
    its own top corners;
  - each download link carries its file's name, size and digest as `data-` attributes, and each
    card where its release came from (`data-release-source`), which is what the tools and the
    tests read;
  - a link inside a note is an inline box, where the shared `.link-target` gave 36.5 px, so the
    notes' links set their padding in `em`;
  - a request made with a token that GitHub answers with 401 is made once more without it, so a
    stale token in the shell doesn't cost the live data;
  - `RELEASES_STRICT` is a build argument of the image too, which the `publish` job sets;
  - each "Release data" table in a job's summary names the folder it was built into, and the dev
    server writes none;
  - the accessibility test for "JavaScript off" blocks the page's scripts, since axe needs
    scripts to run. `downloads.spec` turns JavaScript off for real;
  - CI's build with GitHub out of reach uses port 59999: `fetch` refuses port 9.
- **Contrast** ([§5.1](#51-colours)): nothing fails, and no colour changed. Downloads' text was
  measured at 390, 768 and 1440 px in both languages, with macOS picked, the list open and the
  scripts blocked too. The lowest is the tagline, the only text straight on the felt: 5.61:1 on a
  phone, where large text needs 3:1. The title's foot stop is 3.17:1 at its lowest.
- **Borders:** the mock-up sizes the four card pictures, "Play now", "Coming soon", the phone in
  the Android picture and the motto band inside their borders. The site does the same, and
  `borders.spec` measures each to the pixel beside the mock-up's, wide and on a phone.
- **One cold review,** by a fresh agent, read-only:
  - it found 10 problems, none above severity 3, and all were fixed;
  - the three that mattered: the published image could carry the fallback unnoticed; the smoke
    script failed a page with one card from GitHub and one from the fallback; and
    `check_downloads.mjs` could not read a build made with a base path;
  - the rest: a job summary that the step's `env` can't redirect; a `!` that `bash -e` never
    stops on; the summary's table written several times; the smoke script demanding all seven
    files; a Start line under a missing file; and three long comments.

  The owner chose no second review.
- **The pictures** (`build/shots/phase-3/`, and the private page linked from PR #5):
  - the title, the Browser and Android cards, the notes and the motto band match the mock-up in
    size and place, in both languages, at 1440 and 390 px;
  - the differences are the agreed ones: the real release (M3, M4), the SHA-256 row (M10), which
    makes the Desktop and Terminal cards 40 px taller at 1440 px, the split button (M19), and
    from earlier phases the footer (M11, M14), the title's foot (M17) and the glow (M18);
  - with macOS picked, the Desktop warning's first line breaks one word later than in the
    mock-up's picture, in a box of the same width. The cause is not traced; phase 2 found the
    browser that drew the mock-up's pictures behind a difference of this kind.
- **Left open:**
  - the panel of a missing file has no test of its markup: the real releases have every file, and
    the unit tests don't draw components;
  - `deploy.yml`'s token and its strict mode can't run before phase 7, whose work now lists the
    checks ([Phase 7](#phase-7-release-on-the-owners-server--m--complete));
  - the first note says "tot ce îi trebuie jocului e în arhivă", and the AppImage and the
    terminal's files are not archives. It is the mock-up's sentence;
  - the Rules links, `/about/#rules`, until phase 5.

### Phase 4: Screenshots — M ✅ COMPLETE

- **Work:** [§6.4](#64-screenshots): the data, the thumbnails and full sizes from the image
  pipeline, the grid of 16:10 boxes, the filters, the `<dialog>` viewer, the clips
  ([§9.3](#93-the-clips)); the phone layout; tests. The browser client's four screenshots are
  already in `src/assets/`, from phase 3.
- **Done when:** `compare-en-screenshots`, `compare-ro-screenshots`, their `-phone`,
  `compare-en-screenshot-viewer` and `compare-en-screenshot-viewer-phone` are linked; the viewer
  passes its keyboard and focus tests; the page is within its budget; the owner approves.

**Outcome** (branch `site/phase-4-screenshots`, PR #7, merged into `site/v1` with a merge commit):

- **Built as listed:**
  - the three clips: `tools/make_clips.sh` and `import_assets.py --clips` turn each GIF into a
    WebM (VP9), an MP4 (H.264) and a WebP poster, with no audio. The nine files are 21 to 412 KB
    each, where the GIFs are 0.4, 3.7 and 5.0 MB;
  - the page: `ScreenshotGrid`, `ScreenshotViewer` and `Clip`, a `pause` icon,
    `src/data/screenshots.ts`, and four scripts: the filters, the viewer, the clips, and
    `viewer-steps.ts` for the viewer's small decisions, which the unit tests cover;
  - the budgets of [§11](#11-search-engines-sharing-and-speed), checked for the first time:
    `tools/check_budgets.mjs` in every build, and `budget.spec.ts` in the browser;
  - the version is 0.4.0;
  - the image is about 71 MB of its 80 MB budget.
- **Versions** ([§3.1](#31-always-the-latest-versions)):
  - everything was already the latest, so there was no update commit;
  - TypeScript stays at 6.0.3, because `@astrojs/check` 0.9.12 accepts only `^5 || ^6`;
  - Dependabot had opened no pull request.
- **The clients, against `src/assets/SOURCES.md`:** none of the mock-up's 18 screenshots or two
  clips was new, changed or gone. The desktop client's v2.3.0 regrouped its menu bar (File, Game,
  View), and its README's pictures and GIFs still show the old one.
- **The owner's decisions:**
  - **The desktop pictures are used as they are,** with the old menu bar. A later import
    refreshes them.
  - **The Romanian page's desktop clip is the client's Romanian one (M20).** The other four
    pictures of the clients' READMEs that the mock-up doesn't use stay out.
  - **The filters' count is drawn at 80% of its filter's colour (M21).** At the mock-up's 75% the
    inactive count measured 4.43:1 at 768 px and 4.48:1 at 390 px. At 80% it is 4.81:1 at its
    lowest.
  - **The defaults of the phase's plan, approved with it:**
    - a tile links to one full-size WebP, and the viewer shows that same file;
    - the viewer also closes on a click on its dark ground;
    - the page behind doesn't scroll while the viewer is open;
    - focus starts on Close;
    - a clip has a round pause button, and a clip the visitor paused stays paused;
    - a Romanian word inside an English caption has `lang="ro"`.
  - **Both reviews' fixes, all fifteen, and no third review.**
  - **A clip the visitor started resumes when it comes back on screen.** It stops when none of
    it shows, and plays again when any of it does. The owner saw that on a phone, and kept it.
  - **The comparison pictures on a private page,** linked from the PR, with every Romanian
    sentence of the page in one table.
  - For this phase, the reviewers ran on Fable 5.2 at high effort.
    [§15.2](#152-how-each-phase-runs) is unchanged.
- **What phase 2 left open, settled:** Screenshots has no ornament, as in the mock-up.
  [§5.5](#55-the-parts-every-page-uses) now names the pages that have one. The filters don't
  reuse the OS switch's CSS: the mock-up draws them as a pill, with the gold button's gradient on
  the active one.
- **How the page knows a script ran:** the filters show only under `html[data-os]`, the proof
  Downloads uses. A tile is a real link, so the viewer needs no proof. A clip has `controls` in
  its markup, which its script takes away when it shows the pause button.
- **Where the build departed from this plan:**
  - the viewer's round buttons are 48 and 52 px whole, not 50 and 54: a browser sizes a
    `<button>` by its border box, so the mock-up's numbers include the border. The pause button
    is 46 px whole;
  - the pictures a page loads before a scroll are counted by a browser test, not by a script
    over `dist/`: which pictures load depends on the window;
  - the contrast check reads a see-through text colour and judges it as drawn. Before, it
    stopped on one, and it never saw `opacity`;
  - axe lists every `<video>` without captions as incomplete. `a11y.spec` accepts that for a
    clip and for nothing else, and a test proves the clips decode no audio;
  - the clips run at a constant frame rate (12 frames a second, 10 for the terminal's), so the
    terminal clip keeps the four seconds its last frame is held;
  - a thumbnail's fallback is its largest WebP, not the full-size file;
  - Tab inside the open viewer never reaches the page behind, but after the last button
    Chromium hands the focus to its own toolbar, as it does for every modal dialog.
- **Contrast** ([§5.1](#51-colours)): Screenshots' text was measured at 390, 768 and 1440 px in
  both languages, with each filter picked, the viewer open and the scripts blocked.

  | Text | Lowest contrast | Needed | Where |
  |---|---|---|---|
  | The inactive filters' count, at 80% (M21) | 4.81:1 | 4.5:1 | 768 px, English |
  | The active filter's count, on gold | 5.83:1 | 4.5:1 | 390 px, Romanian |
  | The title's foot stop | 3.17:1 | 3:1 | 390 px, Romanian |
  | The tagline | 5.60:1 | 3:1 | 390 px, English |
  | The inactive filters' label | 6.39:1 | 4.5:1 | 768 px, English |
  | The viewer's position line | 8.14:1 | 4.5:1 | 390 px, Romanian |

- **The budgets:**
  - Screenshots loads 142 to 146 KB of pictures before any scroll at 1440 px, of 400 KB: all 18
    thumbnails, the felt and two posters;
  - its HTML, CSS and JavaScript are about 15 KB gzipped, of 100 KB;
  - no video byte is fetched before a clip plays;
  - no other page is over a budget: Home loads about 100 KB of pictures and Downloads about
    50 KB.
- **Borders:** every tile, its 16:10 box, the badge, the filters' group and one filter measure
  the same as the mock-up's, wide and on a phone. The clips' frames are 0.4 to 0.5 px lower: a
  video's height must be even, so one row of pixels was cut, never scaled.
- **Two cold reviews,** each by a fresh agent, read-only:
  - the first found 10 problems, none above severity 3, and all were fixed. The three that
    mattered:
    - the open viewer could not be pinch-zoomed on a phone;
    - the viewer could show the previous picture under the new caption while a file loaded;
    - the clips kept playing behind the open viewer;
  - the second, of the whole PR again, found 5, none above severity 3, and all were fixed:
    - a sideways drag on a zoomed picture changed the picture instead of panning it;
    - a clip started with little of it showing kept playing off screen;
    - in a short window the viewer's buttons sat on the caption;
    - the caption jumped when a terminal picture loaded in a tall window;
    - a comment was too long;
  - two of the second review's five came from the first one's fixes: allowing pinch-zoom left
    the swipe on while zoomed, and the box that holds a loading picture's place was not capped
    at the file's own size.

  The owner chose no third review.
- **What the tests found in themselves:** two tests of the viewer read it before the dialog's
  close event had run. One failed about one run in ten, the other once in a whole-suite run.
  Both now wait for that event. The new and changed tests were then repeated 20 times each,
  640 runs, with no failure.
- **What the owner's phone found, before the merge** (Android, in Brave, with the built site
  served on the home network):
  - after a swipe in the viewer, the first tap on Previous, Next or Close did nothing, and the
    second worked. The browser makes a fling of its own out of a fast sideways drag, and a tap
    that lands while the fling lives is spent on stopping it;
  - the viewer now claims a one-finger sideways drag for itself (`preventDefault()` on
    `touchmove`), judged once, after the first 10 px. An up-and-down drag, a pinch and a drag
    while zoomed stay the browser's;
  - neither review nor any test had seen it: the tests pressed the buttons with a simulated
    click. The new tests use real touches, and failed on the code as it was;
  - the owner tried it again on the phone, and it works.
- **The pictures** (`build/shots/phase-4/`, and the private page linked from PR #7):
  - the title, the tagline, the filters, all 18 tiles and the "In motion" heading match the
    mock-up in size and place to 0.0 px, in both languages, at 1440 and 390 px. The viewer
    matches too, wide and on a phone;
  - the differences are the agreed ones: videos with a pause button (M6), the Romanian clip
    (M20), the count at 80% (M21), and from earlier phases the footer (M11, M14), the title's
    foot (M17) and the glow (M18).
- **Left open:**
  - the desktop screenshots and clips show the menu bar from before v2.3.0, until the client
    retakes them;
  - the page was tried on one real phone, Android in Brave, which has Chromium's engine. Safari
    on iOS and Firefox are untried, and no test runs in them;
  - on a phone held on its side, Close scrolls away with the picture. A tap on the dark ground
    still closes the viewer;
  - two fixes have no test: the rule that hides a closed viewer in a browser without
    `<dialog>`, which Chromium can't show, and a clip acting on its newest crossing of the
    screen, which can't be forced;
  - the viewer's picture has its caption as its alternative text, as in the mock-up, so a
    screen reader hears the caption twice;
  - the Rules links, `/about/#rules`, until phase 5.

### Phase 5: About — S ✅ COMPLETE

- **Work:** [§6.5](#65-about): the game, the rules and scoring, the computer players, the five
  repositories, the credits (the Android robot's included); the facts checked against their sources
  and the check written in the outcome; the phone layout; tests.
- **Ask the owner** whether the Android robot's credit, Google's English wording, is translated on
  the Romanian page or kept in English ([§6.5](#65-about)).
- **Done when:** `compare-en-about`, `compare-ro-about` and their `-phone` are linked; every fact
  has its source named in the outcome; the owner approves.

**Outcome** (branch `site/phase-5-about`, PR #9, merged into `site/v1` with a merge commit):

- **Built as listed:**
  - the page: `RulesSteps`, `ScoreTable`, `PlayerTable`, `RepoList` and `Credits`, with
    `src/data/computer-players.ts`, `src/data/repos.ts`, and the rules' and credits' addresses in
    `links.ts`. Its six sections have the same ids in both languages: `game`, `rules`,
    `opponents`, `source`, `credits`;
  - the forehead picture as AVIF and WebP at five widths, up to the source's own 1920 px, loaded
    at once, since it shows before any scroll;
  - no script of About's own: the page loads the language script and the header's two modules;
  - the version is 0.5.0;
  - the image is about 71 MB of its 80 MB budget.
- **Versions** ([§3.1](#31-always-the-latest-versions)):
  - `astro` went from 7.4.13 to 7.4.14, `@astrojs/sitemap` from 3.7.6 to 3.7.7,
    `@playwright/test` from 1.65.1 to 1.65.2 and `vite` from 8.4.0 to 8.4.1; everything else was
    already the latest;
  - TypeScript stays at 6.0.3, because `@astrojs/check` 0.9.12 accepts only `^5.0.0 || ^6.0.0`;
  - Dependabot had opened no pull request.
- **The facts and their sources,** checked on 2026-12-02 with every sibling checkout level with
  GitHub. Nothing the mock-up's About says was new, changed or gone.

  | Fact | Source |
  |---|---|
  | 2 to 6 players; 1-8-1 and 8-1-8; forehead and hidden rounds | `romanian_whist_engine` `docs/RULES.md` §1, §3 and §9 |
  | The deal, the trump card, no trump at eight cards | `RULES.md` §4 |
  | The bid the last bidder may not make | `RULES.md` §5 |
  | Follow suit, else trump; what wins a trick | `RULES.md` §6 and §7 |
  | The four scoring rows; one-card rounds and streaks; the highest total wins | `RULES.md` §8, and the desktop README's table, word for word |
  | "The rules are enforced for you" | the desktop README's Features |
  | Seven rows for nine computer players | the desktop README's "The computer players"; the engine README's six strategies, with Reckoner's four presets |
  | The five repositories and their licences; Android's is private | GitHub: the engine, the server and the browser client AGPL-3.0, the desktop and terminal clients GPL-3.0 |
  | "One C++20 engine" | the engine's `CMakeLists.txt` (`cxx_std_20`) |
  | The Romanian words | the desktop client's `i18n/romanian_whist_desktop_ro_RO.ts`; "robot" from the browser client's `src/i18n/ro.page.json` |
  | Credits: the card art and the portraits | the desktop README's Credits |
  | Credits: the fonts | the `LICENSE` of the three `@fontsource` packages (OFL-1.1) |
  | Credits: the Android robot | Google's Android brand guidelines; CC BY 3.0, section 4(b) |

  Three differences are older than the mock-up, and the page keeps them as the mock-up has them:
  - "Reckoner Alpha" and "Socotitor Alfa", where the client and its README write "Reckoner
    (Alpha)" and "Socotitor (Alfa)";
  - the row of Beta, Gamma and Delta without the README's "counting part of every point an
    opponent scores against its own";
  - "AGPL-3.0", as the footer has it, where three READMEs say "AGPL-3.0-or-later".
- **The owner's decisions:**
  - **The Android robot's credit is Google's English sentence on both pages,** with `lang="en"`
    on the Romanian one. Google's guidelines ask for its attribution line and name no language.
    CC BY 3.0 lets the credit be given "in any reasonable manner". Google translates the line on
    its own French, German and other pages, and has no Romanian one, so a Romanian sentence
    would have been the site's own wording.
  - **The Credits text, with three links:** the card art's page, the fonts' licence and the
    Creative Commons licence. Its Romanian heading is "Mulțumiri".
  - **About has no ornament,** as in the mock-up.
  - **M22: the computer players' table fits a phone,** with a thin line between its columns at
    every width, decided after the owner tried the page on a phone (below). The scrolling box
    stays, for a visitor who has enlarged the text.
  - **The defaults of the phase's plan, approved with it:**
    - Credits is not a fifth contents chip;
    - the players' table's box can take the keyboard's focus at every width, with no script.
      Both reviews named it, and the owner kept it both times;
    - About's sections have the 1.55 line height of its canvas, and the header and footer stay
      as on every page;
    - the portraits' sentence names the four tools, as the desktop README does;
    - the forehead picture is the English screenshot on both pages, and is not a link.
  - **Every Romanian sentence of the page, read by the owner:** 48 rows in one table on the
    private page, the 5 of the Credits marked as new. They stand as they are.
  - **Eleven of the two reviews' thirteen findings fixed.** The two left are one finding made
    twice: the table's box as a keyboard stop. The owner chose no third review, as recommended:
    the second one's fixes were small, and tests hold the page where it was at 1440 and 390 px.
  - **A paragraph in `CLAUDE.md`:** the lock file is written with the image's npm (below).
  - **The comparison pictures on a private page,** linked from the PR.
  - For this phase, the reviewer ran on Fable 5.2 at high effort.
    [§15.2](#152-how-each-phase-runs) is unchanged.
- **What earlier phases left open, settled:**
  - **The Rules links have their target.** `/about/#rules`, in the footer and on Home, lands on
    "Rules and scoring" in both languages, and the language menu keeps the `#section`.
    `KNOWN_MISSING_ANCHORS` is empty.
  - **About has no ornament.** [§5.5](#55-the-parts-every-page-uses) names the pages that have
    one.
- **Where the build departed from this plan:**
  - the `#opponents` section has no name of its own: its table's box is the region that the
    heading names, and axe refuses two regions with one name;
  - the chips (46 px high), the steps' numbers (42 px), the picture's frame, the score panel and
    the table's first column are sized inside their border and padding, as the mock-up sizes them;
  - the table's layout follows the width of its own box (a container query), not the window's:
    under 620 px of box, which is a window under 718 px, it fits; from there up it is the
    mock-up's. A browser without container queries keeps the mock-up's table and scrolls it;
  - the line between the columns is drawn inside the second column's cells and takes no room,
    so on a wide window every text and box is where the mock-up has it;
  - the grouped row is marked in `computer-players.ts`, and its name is split after its first
    word in the markup; the dictionaries keep the name whole;
  - the credits' label goes above its sentence where their box is under 620 px, a window under
    762 px, so a sentence beside its label is never narrower than 358 px;
  - the steps' `<ol>` has `role="list"`: Safari drops the role of a list with no markers;
  - the score panel and the table's box are not `Panel`: they have a 16 px radius and no shadow;
  - a link inside a sentence gets its 44 px target from one shared class, `.link-inline`, with
    padding in `em`, which Downloads' notes use too. `.link-target` stays for a link as high as
    its line;
  - Open source keeps 48 px of padding at its foot and Credits has the 88 px, so Open source is
    40 px shorter than the mock-up's;
  - the contrast check reads only the part of a text that a box which scrolls shows. The
    accessibility test enlarges the table's text three times, scrolls the box to its end and
    reads the page again; the felt-map report reads a page again whenever a box cuts text off;
  - the README's status says the four pages are built.
- **Contrast** ([§5.1](#51-colours)): About's text was measured at 390, 768 and 1440 px in both
  languages, and again after the table's change, which made the phone page taller. Nothing
  fails, and no colour changed.

  | Text | Lowest contrast | Needed | Where |
  |---|---|---|---|
  | The title's foot stop | 3.17:1 | 3:1 | 390 px, both languages |
  | The paragraphs on the felt (`--ink-soft`) | 5.26:1 | 4.5:1 | 390 px, Romanian |
  | The tagline | 5.59:1 | 3:1 | 390 px, English |
  | The line under the rules (`--ink-faint`) | 5.60:1 | 4.5:1 | 390 px, Romanian |
  | The chips | 5.83:1 | 4.5:1 | 390 px, Romanian |
  | The players' table's gold headers | 6.98:1 | 4.5:1 | 390 px, Romanian |
  | The score panel's losses (`--bad`) | 7.26:1 | 4.5:1 | 1440 px, English |
  | The licence on a repository card (`--ink-faint`) | 7.90:1 | 4.5:1 | 390 px, Romanian |
  | The players' table's sentences | 8.27:1 | 4.5:1 | 390 px, Romanian |
  | The credits | 8.66:1 | 4.5:1 | 390 px, Romanian |
  | The score panel's gains (`--good`) | 8.97:1 | 4.5:1 | 1440 px, Romanian |

- **The budgets:** About loads 2 pictures, 31.6 KB, before any scroll at 1440 px, of 400 KB: the
  felt and the forehead picture. Its HTML, CSS and JavaScript are about 12 KB gzipped, of 100 KB.
- **Borders:** a chip, a step's number, the picture's frame, the picture, the score panel, the
  table's box, its first column and a repository card measure the same as the mock-up's on a
  wide window. On a phone all do but the table's box and its first column, which are M22: at
  390 px the box is 896 px high in Romanian and 941 px in English, where the mock-up's is
  648 px, and the first column is 148 and 161 px wide, where the mock-up's is 284 px.
- **What the image's build found:** the version update wrote `package-lock.json` with the npm of
  the owner's machine, 11.6.2. Node 26's npm, 11.21.3, which the image and CI run, refused it:
  two `@emnapi` entries were missing.
  - The machine's own `npm ci`, the type check, the unit tests and the browser suite all passed
    on that lock. Only the image's build showed it, before the PR was opened.
  - After the failed build, `docker compose up --no-build` started phase 4's image, and 50 tests
    failed against a site with no About.
  - The lock is written again with npm 11.21.3, and `CLAUDE.md` says how dependencies are
    changed, that the image is built after every update, and to stop when it doesn't build.
- **Two cold reviews,** each by a fresh agent, read-only, of the whole PR. Every finding held
  up against the code, and none was above severity 2:
  - the first found 5. Four were fixed, all in the tests:
    - the test of About's text only checked that each string was somewhere in the canvas file,
      which holds both languages. It now compares key by key and language by language, both
      ways. The page's text was already the mock-up's;
    - the Romanian tests of the Rules links matched the English address too. All five checks
      now compare the path and the `#section` whole;
    - the felt-map report left out the cells that the table's box cut off on a phone;
    - the code that clips a text to its box was written twice, with its comment;
  - the second, after the table's change, found 8. Seven were fixed:
    - the forehead picture's largest file was 1106 px, so it was soft on a high-density screen
      between 601 and 1033 px, such as a tablet's. It now goes up to 1920 px;
    - the credits' sentences had as little as 197 px beside their label between 601 and about
      715 px, where a phone on its side is;
    - Safari with VoiceOver would not have announced the steps as a list;
    - the comparison report marked every differing text of the players' section as M22, and
      the felt-map report said nothing was cut off whatever its own list held;
    - the code that splits the grouped name would have drawn a one-word name twice;
    - three comments told history;
  - both named the table's box as a keyboard stop at every width, and the owner kept it.
  - the two things a visitor would have seen, the soft picture and the squeezed credits, were
    in the first build and at neither of the mock-up's two widths, so no picture showed them.
- **What the tests proved about themselves:** each new and changed browser test was repeated 20
  times after every round of changes, 6,880 runs in all, with no failure. For the two tests
  that had been blind, the thing they guard was broken on purpose: the old test passed and the
  new one failed.
- **What the owner's phone found, before the merge** (Android, in Brave, with the built site
  served on the home network):
  - the players' table scrolled sideways, as the mock-up's does, and the owner did not want a
    phone to need that. Three layouts were drawn over the built page, and the owner chose the
    one that fits: M22. The owner tried the built change on the phone, and it works;
  - the rules link opened GitHub's error page once. Its address was right: GitHub was refusing
    some requests from the owner's network just then ("abuse detection"), most likely because
    about ten test runs that day had each asked github.com whether every download file
    answers. The link opened a little later;
  - the owner reported nothing else from the list of things to try.
- **What GitHub's outage meant:** GitHub's Actions was out for almost three hours on
  2026-12-02, from the push of the table's change onwards, and neither that push nor the next
  one, of the second review's fixes, ever got a CI run. Meanwhile everything CI does was run on
  the owner's machine on the head commit: the type check, the unit tests, both builds, the
  browser tests against the preview, the image, and the browser tests against the container.
  When Actions came back, CI was started by hand on the head commit, and both its jobs passed.
- **The pictures** (`build/shots/phase-5/`, and the private page linked from PR #9):
  - drawn in the same browser with the same fonts, no text of the title, the chips, The game,
    Rules and scoring or the five cards differs from the mock-up's in position, width or line
    count, in both languages, at 1440 and 390 px, and at 1440 px none of the players' table's
    does either. No box differs by more than 0.05 px;
  - the differences are the players' table on a phone and the line between its columns (M22),
    the Credits section (M7), Open source's shorter foot, and from earlier phases the footer
    (M11, M14), the title's foot (M17) and the glow (M18);
  - in the mock-up's own pictures a line can break a word earlier or later. Another browser
    drew those pictures.
- **Left open:**
  - the table's box is a keyboard stop at every width, and scrolls only when the text is
    enlarged;
  - the forehead picture shows the desktop client's menu bar from before v2.3.0, as the other
    desktop pictures do;
  - the page was tried on one real phone, Android in Brave. Safari on iOS and Firefox are
    untried, and no test runs in them;
  - eleven older lists of the site have no markers and no `role="list"`, so Safari with
    VoiceOver may not announce them as lists. Only About's steps were given the role;
  - a full browser run asks github.com whether every download file answers, and after about
    ten runs in a day GitHub refused requests from the owner's network for a while;
  - if the engine's rules or the desktop README's table of computer players change, About's
    text is changed by hand: nothing reads them at build time;
  - the owner wants every link that leaves the site to open in a new tab, in a pull request of
    its own after this phase.

### Phase 6: finish — M ✅ COMPLETE

- **Work:** a last look at the 404 pages, which phase 1 built whole
  ([§6.6](#66-the-404-pages)); the metadata, sitemap, `robots.txt`, the
  sharing pictures and the structured data ([§11](#11-search-engines-sharing-and-speed)); the CSP,
  one policy for both the headers and the `<meta>`, and its tests ([§12](#12-security-and-privacy));
  the size budgets; a full keyboard and screen reader pass over every page (NVDA or VoiceOver, by
  the owner or noted as not done); reduced motion; a last look at every page at 360, 390, 768, 1024,
  1440 and 1920 px.
- **Done when:** every check of [§13](#13-testing) passes in CI; the comparisons of every page are
  linked once more; the owner approves.

**Outcome** (branch `site/phase-6-finish`, PR #12, merged into `site/v1` with a merge commit):

- **Built as listed:**
  - one policy, written once in `src/data/csp.ts`: Caddy's header, and a `<meta>` derived from it
    in every built page, with the referrer policy `<meta>`, both before anything the page loads
    ([§12](#12-security-and-privacy));
  - the sharing tags on the four pages in both languages, and the two sharing pictures, 46 and
    55 KB, drawn by `tools/make_og.mjs` from two pages only the dev server has
    ([§9.4](#94-fonts-icons-and-images-made-for-the-site), [§11](#11-search-engines-sharing-and-speed));
  - `robots.txt`, written by the build with the sitemap's whole address;
  - one JSON-LD `VideoGame` on each Home page;
  - `role="list"` on the eleven lists with no markers, How to play's numbers hidden from a screen
    reader, and the viewer's caption said once (M24);
  - the build's check reads each page's head, the structured data and `robots.txt`
    ([§13.3](#133-after-the-build));
  - the 404 pages, the sitemap, the budgets and the reduced motion of earlier phases were looked
    at again and needed no change;
  - the version is 0.6.0, and the image is 71.4 MB of its 80 MB budget.
- **Versions** ([§3.1](#31-always-the-latest-versions)): the three `@fontsource` packages went
  from 5.3.0 to 5.3.1, and everything else was already the latest. TypeScript stays at 6.0.3,
  because `@astrojs/check` 0.9.12 accepts only `^5.0.0 || ^6.0.0`. Dependabot had opened no pull
  request.
- **The owner's decisions:**
  - **The two `<meta>` tags are in every built page,** not only the build for GitHub Pages, so
    that every test run is held to a policy and the site needs no second kind of build.
  - **Other browsers: one run by hand** in Playwright's Firefox and WebKit, not in CI.
  - **The screen reader pass is the owner's** (below).
  - **M24: the viewer's picture has an empty alternative text,** and its caption is its text.
  - **The sharing pictures,** seen and accepted: Home's title, ornament, tagline and card fan on
    the felt, one per language. Their alternative text is the brand and the tagline, so the phase
    added no word in either language.
  - **The defaults of the phase's plan, approved with it:**
    - the structured data's `url` is Home in the page's language, and the game's own address is
      its play action;
    - its `license` is both GNU addresses, as the five repositories have them;
    - the 404 pages have no sharing tags;
    - `<main>` has no `tabindex`, and `section#opponents` stays unnamed;
    - there is no web manifest;
    - axe at the three new widths runs on the ten plain pages, not on every open menu and state.
  - **Two things on Home, seen and accepted as they are.** Both are between the mock-up's two
    widths and follow its own rules for how a row wraps: about 150 px of empty felt above the card
    fan from 601 to about 1100 px, where the hero is one column; and at 768 px the four features
    wrapping as three and one, with a rule left at the end of the first row, and the three steps
    as two and one.
  - **Eleven of the two reviews' twelve findings fixed.** The one left is the viewer's missing
    failed state (below). The owner chose no third review, as recommended.
  - For this phase, the reviewer ran on Fable 5.2 at high effort.
    [§15.2](#152-how-each-phase-runs) is unchanged.
- **What earlier phases left open, settled:**
  - the policy and referrer `<meta>` tags and their tests, left by phase 1;
  - the structured data on Home, left by phase 2;
  - the eleven lists with no `role="list"`, left by phase 5;
  - the viewer's caption said twice, left by phase 4;
  - Firefox and WebKit, which no test had run in, left by phases 4 and 5: tried once (below). A
    real Safari on iOS is still untried.
- **Where the build departed from this plan:**
  - `robots.txt` is written by the build, not kept in `public/`: a file there could not name the
    sitemap by its whole address;
  - the pages the sharing pictures are taken from are `/og-card-ro` and `/og-card-en`: Astro's
    router refuses a path with a segment that is a language;
  - the build's check has its own copy of the two Open Graph locales, so that the pages are
    checked against the plan and not against their own source;
  - where the image is tested, Caddy's header and the `<meta>` are both in force and the browser
    reports each refusal twice; the test of the policy counts a refusal once;
  - the README's status says the pages are finished and that the release is what is left.
- **The last look:**
  - **six widths:** no page scrolls sideways at 360, 390, 768, 1024, 1440 or 1920 px, in either
    language, the 404 pages included, and nothing overlaps or is cut off in the sixty pictures;
  - **contrast** ([§5.1](#51-colours)) at the three widths that had no check before. Nothing
    fails, and no colour changed:

    | Width | Lowest gold title, 3:1 needed | Lowest other text, 4.5:1 needed |
    |---|---|---|
    | 360 px | 3.13:1, Home's title | 5.02:1, the 404 page's sentence |
    | 1024 px | 3.21:1, Screenshots' title in Romanian | 4.89:1, "Android (în curând)" on Home |
    | 1920 px | 3.26:1 | 5.16:1 |

  - **the keyboard:** on every page, at 1440 and 390 px, Tab reaches every link, button and
    focusable box once and in order, each with its ring, on screen and not covered;
  - **reduced motion:** the only transition of the site is the screenshot tile's lift, and it is
    off, as the clips' own start is.
- **The budgets:** each page's HTML, CSS and JavaScript is between 8.5 KB (the 404 pages) and
  15.9 KB (Screenshots) gzipped, of 100 KB.
- **Firefox and WebKit, once, by hand:** 547 tests passed in Firefox with 31 skipped, and 537 in
  WebKit with 41 skipped; none failed. WebKit started on the owner's machine with nothing to
  install.
  - **Firefox showed two faults of the site, both fixed:**
    - Tab stopped on each clip's picture, with nothing to do there, before its button: Firefox
      keeps a video focusable after its controls are taken away;
    - on a slow connection the viewer showed the last picture under the next caption until the new
      file came: `decode()` answers for the picture on show, as the specification has it and as
      Firefox does. The viewer now waits for the new file's own `load` event.
  - The skipped tests need Chromium's touch input, its decoded-bytes counter or its sub-pixel
    layout, or meet a quirk of Playwright in that browser. Each says which.
- **Two cold reviews,** each by a fresh agent, read-only, of the whole PR. Every finding held up
  against the code, and none was above severity 2:
  - the first found 8, and all were fixed:
    - the build's check only counted the referrer `<meta>`, while its comment and the README
      said both tags come first. It now fails one that sits after a script;
    - a bad `og:url` was reported as a bad `og:image`;
    - the picture tool could draw from a server an earlier run had left on its port, since
      Astro's dev server moves to the next port when its own is taken. It now refuses;
    - the viewer left a listener on its picture for every screenshot shown;
    - the sharing pictures' unit test failed in a checkout whose path has a space;
    - the keyboard test's guard for a page that ends in a video came after the step it guards;
    - five comments named the phase or were longer than three lines;
  - with them, by the owner's decision, the viewer was hardened where the review could not tell:
    it acts on a `load` event only when the file asked for has come. The first form of that
    check, by the picture's address alone, failed in WebKit, which names the new address before
    the file has arrived; the picture must also be complete;
  - the second, after those fixes, found 4. Three were fixed:
    - the picture tool left its dev server running when it was killed;
    - one check of the how-to-play test had the English title written in, so it checked nothing
      on the Romanian page;
    - the viewer's `error` event lacked the guard its `load` event had. With real failures the
      reviewer could not make a stale one arrive, in 184 tries across the three browsers. A
      picture that really fails ends as it did before, in all three;
  - the fourth is left: a full-size screenshot that fails to load shows its caption and no
    picture, with no sign of the failure. The viewer never had a failed state; with M24 it also
    lost the alternative text that Chromium and Firefox drew in the picture's place.
- **What the tests proved about themselves:**
  - the browser tests went from 387 to 719, and 702 of them run against the image; the unit
    tests from 341 to 437;
  - each new and changed browser test was repeated 20 times after every round of changes, 10,820
    runs in all, with no failure;
  - for each new check, what it guards was broken on purpose and the check failed: the three
    sets of breaks before the reviews failed 136 tests and the build's own check, and each of the
    viewer's fixes was taken out in turn.
- **The owner's pass, before the merge,** with the built site served on the owner's machine:
  - **the screen reader, on the desktop:** the checklist with Orca in Firefox (the skip link, the
    lists and their counts, both menus, the links that open a new tab, Downloads' switch,
    Screenshots' filters and the viewer's caption, About's table). It works, and the owner
    reported nothing to fix;
  - **on a phone, no screen reader was tried,** by the owner's decision: TalkBack is untested.
    NVDA and VoiceOver were not tried either;
  - **the phone itself did not open this phase's build.** The viewer's changes were tried with
    Chromium's touch input, and in Playwright's Firefox and WebKit, and on no real phone.
- **What the picture tool does not promise:** in about one run in six the Romanian sharing
  picture came out 9 bytes larger than the committed one, with 6 pixels of the card fan a few
  levels off. The cause was not found. The committed pictures are the ones the owner saw.
- **CI** passed on the head commit after the first build (`5f4c12f`, run 47828347876), after the
  first review's fixes (`993df8c`, run 47853436998) and after the second's (`eeb8f9f`, run
  47893174126).
- **The pictures** (`build/shots/phase-6/`, and the private page linked from PR #12):
  - of the 82 pictures both phases took, 50 are the same as phase 5's pixel for pixel;
  - the other 32 differ in three places only: the version in the footer; the desktop client's
    v2.6.0 of 2026-12-06 on Downloads, which the build read from GitHub; and the frame a clip
    happened to be on;
  - so the pages differ from the mock-up only where the earlier phases' outcomes say they do.
- **Left open:**
  - the viewer has no failed state;
  - in Firefox, after Enter on the phone menu's Play Online, the Menu button has the focus and no
    ring, because the new tab has the focus when the script moves it;
  - no screen reader has read the site on a phone: TalkBack is untested, as are NVDA and
    VoiceOver;
  - a real Safari on iOS is untried, and the owner's phone did not open this phase's build;
  - there is no web manifest, and the 192 and 512 px icons are linked from nowhere;
  - the picture tool does not always draw the same bytes;
  - the desktop screenshots and clips still show the menu bar from before the client's v2.3.0,
    and the client is now at v2.6.0.

### Phase 7: release, on the owner's server — M ✅ COMPLETE

Phases 7 and 8 of the first plan, as one (decided by the owner, 2026-12-08): the site is released
straight to the owner's VPS, at `ewhist.ro`. GitHub Pages is not used
([§14.4](#144-hosting)), and the language is not picked by IP address
([§7.3](#73-picking-the-language-by-location)).

- **The owner's steps,** which the phase's own plan lists in order, with the exact commands:
  - the DNS records of `ewhist.ro`, which the owner bought on 2026-12-08: the domain itself and
    `www`, pointing at the server. The game's five names (D25) can go in at the same time;
  - the repository variable `SITE_URL`, set to `https://ewhist.ro`;
  - the image's package made public on GitHub (decided by the owner, 2026-12-08). The repository
    may become private later, and the server would then log in to `ghcr.io`;
  - the commands on the server: the agent gives them in order, each with what to expect after
    it, and the owner runs them (decided by the owner, 2026-12-08).
- **Work:**
  - **what was only for GitHub Pages is taken out:** `deploy.yml`, `npm run build:pages` and
    `tools/pages.mjs`, the browser tests of the Pages build and their server, and the rule that
    sends a missing English address to the English 404 page. `npm run e2e` then builds once.
    `BASE_PATH` stays a setting, with its unit tests. The outcome brings [§4](#4-code-layout),
    [§6.6](#66-the-404-pages), [§7.3](#73-picking-the-language-by-location),
    [§8](#8-release-data), [§12](#12-security-and-privacy), [§13](#13-testing) and
    [§14](#14-building-running-and-deploying) up to date, and the README;
  - **the desktop client's pictures and clips, refreshed** (M25): the client retook them on
    2026-12-07. `tools/import_assets.py`, then `--clips`; the one test that holds a picture's
    height; the two captions that no longer said what their pictures show, in both languages.
    None of the README's four new pictures is added (decided by the owner, 2026-12-08);
  - the fallback release data, `releases.fallback.json`, brought up to the clients' latest;
  - `CHANGELOG.md` with `1.0.0`; `package.json` at `1.0.0`;
  - **the site beside the game's server, behind the game's Caddy,** which holds ports 80 and 443
    ([§14.3](#143-docker)): `deploy/docker-compose.yml` in a form that listens on the loopback address only; the
    block for the game's Caddyfile, with `www.ewhist.ro` leading to `ewhist.ro`; HTTPS by the
    game's Caddy; the site's headers, caching and 404 pages arriving whole through it, which the
    smoke test of the live site shows; whether an access log is kept
    ([§12](#12-security-and-privacy));
  - **the daily refresh of the release data** ([§14.6](#146-ci-and-automation)), with three
    things to see once it runs:
    - its summary names both releases as read from GitHub, with every file;
    - an image is never published from data that is not whole (`RELEASES_STRICT=1`). CI shows it
      on every run: a strict build with GitHub out of reach (`RELEASES_API_URL` pointed at a
      closed port) must fail;
    - a refresh that cannot read whole data publishes nothing, so the server keeps the image it
      has. Run by hand it says the published image is current; run with `force` it builds, tests
      and publishes; and it has run once by itself;
  - the feature branch's pull request into `master`. Once the owner has approved and it is
    merged, **`master`'s build publishes the image for the first time, as `latest`**
    ([§14.2](#142-versions-tags-and-the-changelog)), and the server runs that one first. The
    `publish` job has never run, and it tests the image before it pushes it. Then, with the site
    seen working on the server, the tag `v1.0.0`, which publishes `1.0.0` and `1.0`, and the
    server moves to `1.0`. The Dockerfile asks for `SITE_URL` above `npm ci`, so that a missing
    address fails at once; the cost is that the install runs again whenever the address differs,
    as it does in the `publish` job. Weigh the two here: the check in a stage of its own, or the
    seconds accepted;
  - the site live at its domain; a smoke test against it (`tools/smoke.mjs` with the site's
    address: every page, both 404 pages, the headers and the caching; and `npm run
    check:downloads -- --url` with it finds every download right);
  - on the live site, what [§19](#19-left-to-do) leaves untested and a phone can settle:
    TalkBack with phase 6's checklist, and the viewer under a real finger;
  - the sitemap submitted by hand in Google Search Console and Bing Webmaster Tools
    ([§11](#11-search-engines-sharing-and-speed)), each with a property the owner verifies;
  - then, the owner deciding each, small pull requests in the other repositories that link to
    the site: the READMEs, and the browser client's About;
  - **a small pull request against `master` that takes `target-branch: site/v1` out of
    `.github/dependabot.yml`,** so that Dependabot's updates go to `master` once the feature
    branch is merged ([§14.6](#146-ci-and-automation)).
- **Done when:** the site is served from the owner's server at `https://ewhist.ro/`, with its headers; the
  image is published; the release data has been seen to work in the three ways above; the sitemap
  is submitted; and the owner approves.

**Outcome** (the code on branch `site/phase-7-release`, PR #16, merged into `site/v1` with a merge
commit; the feature branch into `master` by PR #18; the tag `v1.0.0` on `a2f37fd`):

- **The site is live at `https://ewhist.ro/`,** as version 1.0.0, since 2026-12-08. The owner's
  server runs the image `1.0`, behind the game's Caddy.
- **The pull requests,** in order:
  - #13, #14 and #15, of this plan only: the release straight onto the server, the domain, and
    the phase's details;
  - #16, the code, against `site/v1`;
  - #17, after the owner looked at the server: the site listens on the loopback address;
  - #18, `site/v1` into `master`. Its merge published the first image, `latest`;
  - #19, against `master`: Play Online goes to the game's new address, and the viewer keeps its
    swipes under a slight zoom. The tag is on its merge;
  - #20, against `master`: Dependabot's updates go to `master`, and CI builds pushes to `master`
    only.
- **Built as listed:**
  - **GitHub Pages is out:** `deploy.yml`, `npm run build:pages`, `tools/pages.mjs`, the Pages
    build's browser tests and their server, and the rule for a missing English address.
    `npm run e2e` builds once. One of those tests is kept in another form: a 404 page three levels
    down finds its files and its links;
  - **the desktop client's eight pictures and two clips** are the ones the client retook (M25).
    The pictures are 1920×1080, where they were 1920×1043; the clips are shorter, 23.3 and 17.8
    seconds. The test that holds a picture's height follows, and the two captions say what their
    pictures now show, in both languages;
  - the fallback release data is at the desktop's v2.6.0 and the terminal's v2.5.7;
  - `deploy/docker-compose.yml` has one form, behind a proxy, and
    `deploy/examples/ewhist.caddy` holds the lines that proxy needs ([§14.3](#143-docker)). The
    smoke script also checks that no answer has a `Via` header;
  - **CI's new steps** ([§13.4](#134-the-image), [§14.6](#146-ci-and-automation)): the image
    behind another Caddy, with the smoke script through it; a strict build with GitHub out of
    reach, which must fail; the changelog's section for the version; and a `publish` job that
    builds the image, tries it, and pushes that same build;
  - `refresh.yml`, the daily refresh ([§14.6](#146-ci-and-automation));
  - `tools/check_downloads.mjs` prints every file of both releases, and ends with 20 when a link
    or a file is wrong and with another code when it could not check;
  - `CHANGELOG.md`, with `1.0.0` written for visitors, and the README: the status, how the site
    is deployed, and what to do after a client's release;
  - the version is 1.0.0, and the image is 73 MB of its 80 MB budget.
- **Versions** ([§3.1](#31-always-the-latest-versions)): `vite` went from 8.4.1 to 8.4.2, with the
  lock file written by the image's npm, 11.21.3. Everything else was already the latest, and
  TypeScript stays at 6.0.3. Dependabot, pointed at `master` after the release, found nothing to
  update.
- **The owner's decisions:**
  - **the domain,** `ewhist.ro`, bought on 2026-12-08 (D2), and the game's place in it (D25);
  - **none of the desktop README's four new pictures is added,** so Screenshots keeps its 18;
  - **the two captions,** as proposed: the round history's, and the desktop clip's;
  - **the server is updated by hand:** nothing is installed there to do it;
  - **the pictures, the Downloads card's new crop, the captions in place and the changelog's
    text,** seen on a private page and accepted;
  - **the defaults of the phase's plan, approved with it:**
    - the daily refresh is strict, and publishes nothing when it cannot read whole data;
    - it compares GitHub with the published image, and then the live site with that image;
    - the server was brought up on `latest` and tried before the tag;
    - the server follows `1.0`, not `1.0.0`;
    - an image is tested before it is pushed;
    - the mock-up keeps its old pictures;
    - no browser opens a build under a base path any more;
    - the live site gets the smoke script and the check of the downloads, not the browser tests:
      that many requests from one address is what CrowdSec is there to stop;
  - **all twelve of the two reviews' findings fixed,** and no third review, as recommended;
  - for this phase too, the reviewer ran on Fable 5.2 at high effort.
    [§15.2](#152-how-each-phase-runs) is unchanged;
  - **the website's link in the browser client's About waits for that client's next release:**
    it would take a release and a new start of the game for one link;
  - **the phase closed before the refresh had run by itself** (below).
- **What earlier phases left open, settled:**
  - the `publish` job, which had never run, and the Compose file, which had never started the
    site on a server, left by phases 1 and 3;
  - the build for GitHub Pages and its workflow;
  - the desktop pictures and clips with the old menu bar, left by phases 4 and 5;
  - `target-branch: site/v1` in Dependabot's file, left by phase 1;
  - Play Online's address;
  - TalkBack, and the viewer on a real phone, left by phase 6 (below).
- **Where the build departed from the phase's plan:**
  - **the site listens on the loopback address,** not on a Docker network shared with the proxy
    (PR #17): the game's Caddy runs on the machine's own network, which the owner's look at the
    server showed;
  - **Play Online's links changed in this phase,** not in a later release: the game moved the
    same day, so 1.0.0 was tagged with them;
  - **the refresh keeps its look at the live site:** the server's CrowdSec lets GitHub's runners
    through;
  - **the Dockerfile's `SITE_URL` check was not weighed.** It is still above `npm ci`
    ([§19](#19-left-to-do));
  - the phase was to close when the refresh had run once by itself, and closed without it.
- **The server,** as the owner's read-only commands showed it:
  - the game's Caddy, 2.11.9 with CrowdSec, runs on the machine's own network and reaches the
    game at `127.0.0.1:8080`. Its Caddyfile is one mounted file, and a reload takes it in;
  - what the game's own block imports serves the site too: HTTPS and its certificate,
    `Strict-Transport-Security`, compression, CrowdSec, and an access log kept for 30 days
    ([§12](#12-security-and-privacy));
  - the owner put the site's folder beside the game's, with `deploy/docker-compose.yml` and an
    `.env`, and added the blocks to the Caddyfile: `ewhist.ro`, with the lines of
    `deploy/examples/ewhist.caddy`, and `www.ewhist.ro`, which leads to it. The Caddyfile is the
    owner's and is not in this repository;
  - Docker's commands need `sudo` there;
  - the image's package was public from its first publication, as the repository is.
- **The release, on 2026-12-08, in order:** the DNS records; the repository variable `SITE_URL`;
  PR #18 merged, which published `latest`; the server on `latest`; the checks below; the game
  moved; PR #19; the tag `v1.0.0`, which published `1.0.0` and `1.0`; the server on `1.0`; the
  checks once more.
- **The live site, checked:**
  - the smoke script's 22 checks pass against `https://ewhist.ro`, and the check of the downloads
    finds every file right;
  - through the game's Caddy the site's headers, caching, compression and both 404 pages arrive
    whole, with no `Server` and no `Via` header;
  - `www.ewhist.ro` and plain HTTP lead to `https://ewhist.ro/`.
- **The game's move,** which was the owner's work on the server: the game answers at
  `online.ewhist.ro`; `play.` and `game.` lead to it in English, and `joaca.` and `joc.` in
  Romanian; `whist.akdscloud.eu` leads to it with the path kept. The owner played a game at the
  new address on a phone, over mobile data, and Play Online opens it in the page's language.
- **On the owner's phone** (Android, Brave), on the live site:
  - **the viewer showed a fault, now fixed** (PR #19): after the phone was turned, or after a tap
    on the picture, swipes did nothing. The page was left zoomed by a few percent, which
    nobody can see, and the viewer took any zoom for a visitor panning a picture. It now counts
    the page as zoomed in from 1.15 times. The owner confirmed that the viewer works;
  - **TalkBack reads the site,** and the owner reported nothing to fix.
- **The refresh, seen to work:**
  - **by hand:** it says the published image is current and that the live site is on it;
  - **by hand, with `force`:** it built the image again, strictly, tried it, and published it as
    `1.0.0` and `1.0`. The server went on running the build it had, with the same pages;
  - its summary names both releases as read from GitHub, with every file;
  - CI shows on every run that a strict build fails when GitHub cannot be asked;
  - **by itself, not yet:** the first scheduled run was due on 2026-12-09 at 03:17 UTC, and
    GitHub made none and gave no reason. The workflow is active and on `master`, and GitHub
    reported no incident that night. The owner closed the phase with that open
    ([§19](#19-left-to-do)).
- **Two cold reviews** of PR #16, each by a fresh agent, read-only. Every finding held up against
  the code:
  - the first found 8, and all were fixed. Three were rated important, and each came from the
    brief the implementer was given, not from a slip of its own:
    - a failed read of the version tags was taken for "no version yet", so the refresh would
      have ended green having done nothing;
    - an image that could not be pulled was taken for "not published yet", in the same way;
    - the queue the refresh shares with the `publish` job was not a queue: a waiting run could
      be dropped. It now keeps every run (`queue: max`);
    - the other five: the check of the downloads could not tell "wrong" from "could not check";
      a note about `SITE_TAG` was not true; the comparison report's marks for M25; the
      changelog's check read the dots of a version as "any character"; and a comment of four
      lines;
  - the second, after those fixes, found 4, and all were fixed:
    - a file that GitHub refused to answer for (403, 429 or a server error) counted as a wrong
      link. Only a file that is gone, or of another length, does now;
    - the check's verdict ended with 1, which Node also ends with when a script crashes. It is
      20 now;
    - CI started the smoke script before the outer Caddy answered;
    - a comment in `releases.ts` that no longer held.
- **The tests:** the unit tests went from 437 to 456. The browser tests are 716, where they were
  719: those of the Pages build went, and others came. All of them run against the image too.
- **CI** passed on the head commit of PR #16 after the first build (`8ff9ebd`, run 48048074750),
  after the first review's fixes (`c87e6fe`, run 48051997287) and after the second's (`436226f`,
  run 48055730599); on `master` after PR #18 (run 48065081185); and on the tag (run 48084017405),
  which published the release.
  - One run was cancelled, with every test passing: Ubuntu's mirror took 15 minutes over the
    browser's system packages, and the job passed its 20 minutes. Run again, it passed
    ([§19](#19-left-to-do)).
- **The pictures** (`build/shots/phase-7/`, and the private page the owner saw): the pages differ
  from phase 6's where a desktop picture or clip is, in the two captions and in the footer's
  version. The mock-up keeps the older pictures, so there the site differs from it by M25, and
  nowhere else that earlier outcomes do not name.
- **After the release:**
  - **the sitemap** is in Google Search Console since 2026-12-09, under a property for the whole
    domain that the owner verified by a DNS record. Bing Webmaster Tools is not done;
  - **the other repositories link to the site:** the READMEs of the engine, the desktop, terminal
    and browser clients and the server name `ewhist.ro` and `online.ewhist.ro`
    (`romanian_whist_engine#47`, `romanian_whist_desktop#183`, `romanian_whist_terminal#56`,
    `romanian_whist_web#41`, `romanian_whist_server#30`). None of them named the old address;
  - `CLAUDE.md` describes work that starts from `master`.
- **Left open:**
  - the refresh's schedule has never fired;
  - Bing Webmaster Tools does not have the sitemap;
  - the browser client's About does not link to the site;
  - CI downloads the browser and its system packages on every run, and a slow mirror can push
    the job past its time;
  - the Dockerfile's `SITE_URL` check is above `npm ci`;
  - no browser opens a build under a base path;
  - Firefox and WebKit have not run the tests since phase 6, a real Safari on iOS is untried,
    and NVDA and VoiceOver have never read the site;
  - the terminal client's `master` cannot take a pull request that changes only its README
    without the administrator's override.


### Later, when there is a reason

- **The language by IP address** ([§7.3](#73-picking-the-language-by-location), D23): put off by
  the owner on 2026-12-08, as worth a small effort and no more. The reason to build it would be
  visitors seen to land on the wrong language once the site is live.
- **Android:** when the app is published and its repository is public, its card gets its store
  link, the "(soon)"s go, and About's list gets a sixth card. No link to the repository until then.
- **A news or changes page**, if the owner wants one: the clients' changelogs, gathered at build
  time.
- **The releases trigger** of [§8](#8-release-data), from the client repositories.
- **Below about 312 px,** the hero's title "Romanian" (60 px at least) and the steps' panels on Home
  (`minmax(280px, 1fr)`) run past the screen. Both are the mock-up's values.
- **macOS:** when `romanian_whist_desktop#64` and `romanian_whist_terminal#55` are fixed, the
  warning's first sentence, the requirement, changes (and the terminal's "Ubuntu 24.04 or later" line
  with it, if #55 changes that). If the builds are ever signed and notarised, the "experimental"
  label goes.

---

## 16. Risks

| Risk | What keeps it small |
|---|---|
| Astro 7's API differs from what this plan assumes | The plan names features, not calls; phase 1 checks each against Astro's documentation and writes any difference in its outcome |
| The latest version of something breaks something | Each phase updates first, in a commit of its own, and the checks and tests run before the phase's work; a version held back is written in [§3.1](#31-always-the-latest-versions) with its reason |
| `@astrojs/check` and TypeScript 7 | TypeScript stays on 6.0.x until `@astrojs/check` allows 7 ([§3.1](#31-always-the-latest-versions)) |
| GitHub's API is down, rate-limited or answers differently at build time | The workflow's token; the committed fallback; a build that is published fails loudly and publishes nothing, the daily refresh included, so the server keeps the image it has; unit tests on recorded answers ([§8](#8-release-data)) |
| The image's build has no network, or no token | The fallback, and the build says so; the token is a BuildKit secret, so it is never in a layer |
| A client renames its release files | The mapping test, and the build's check that every system has its file, fail and say which |
| The CSP and Astro's inline scripts and styles | There is none: stylesheets and scripts are files (`inlineStylesheets: 'never'` and `assetsInlineLimit: 0`), so one `'self'` policy serves as header and `<meta>`; a check over `dist/` fails on any inline code or `data:` address, and a browser test fails on any violation, against the image too ([§12](#12-security-and-privacy)) |
| The gold page titles fail 3:1 on the lighter felt, in the mock-up | Measured in phase 1, and the owner accepted a lighter foot stop for the gradient, `#d6ab52` (M17); the check of §13.2 holds every gold title to 3:1 on the felt as rendered ([§5.1](#51-colours)). Home's `--gold-warm` heading is measured in phase 2 |
| The daily refresh is a scheduled workflow: GitHub turns it off after 60 days with no activity in the repository, and may drop a scheduled run with no word, so new releases would stop reaching the site | The refresh says which releases it found, and it can be run by hand after a client's release; the release trigger of §8 removes the need; until then, a push now and then keeps it on, and once it is off the Actions tab has a button that turns it on again ([§14.6](#146-ci-and-automation)) |
| A time zone isn't a location: a traveller, or a Romanian abroad with a foreign time zone, is sent to English | A language picked in the menu always wins and is kept; the redirect happens only on the first page of a visit and never traps the back button; the IP address would be no better for a Romanian abroad, and is not built ([§7.3](#73-picking-the-language-by-location)) |
| Search engines and redirects: a crawler moved away from the page it asked for, or both languages mistaken for one | The script skips crawlers by user agent; the pages are the same for everyone; `hreflang` and canonical URLs name both languages ([§11](#11-search-engines-sharing-and-speed)) |
| Dependabot reads its configuration only from `master`, so a file on the feature branch does nothing | The file went to `master` first, at the start of phase 1, with `target-branch: site/v1`, which was taken out after the release ([§14.6](#146-ci-and-automation)) |
| The image's build takes every core of the owner's machine (Astro's image step) | The build script and the Dockerfile cap it (`UV_THREADPOOL_SIZE=2`, `VIPS_CONCURRENCY=1`), and the Docker build runs under `nice` ([§14.3](#143-docker)) |
| The pages are heavy: 18 screenshots and two clips | The image pipeline's sizes, lazy loading, videos instead of GIFs, and the budgets in CI |
| The Romanian drifts from the games' own words | The glossary of [§7.2](#72-the-romanian-words); the owner reads every page in Romanian in its phase |
| The phone layouts lose something the wide ones have | The mock-up's phone pictures are compared in every page phase, as the wide ones are |
| The site's facts drift from the clients (a new computer player, a new platform) | Each fact's source is named in phase 5's outcome; the release data is automatic |
| A reviewer sees the implementer's account and is biased by it | The reviewer is a fresh agent with only the requirements; the outcome is written after the review ([§15.2](#152-how-each-phase-runs)) |

---

## 17. Decisions, with defaults

The plan assumes each default until the owner decides otherwise.

| # | Question | Default |
|---|---|---|
| D1 | What is the site built with? | **Decided by the owner, 2026-11-26:** Astro, TypeScript and plain CSS, static, no UI framework, no backend of its own |
| D2 | Its address? | **Decided by the owner, 2026-12-08:** `https://ewhist.ro/`, a domain the owner bought that day, with `www.ewhist.ro` leading to it. (`whist.ro` and `rowhist.ro` were taken; `.ro` says Romanian, and the name is the same in both languages. On 2026-11-26 it was `conectionist.github.io/romanian_whist_site`, for the time being) |
| D3 | Where is it hosted? | **Decided by the owner, 2026-12-08:** the owner's VPS, behind Caddy, from the Docker image with Docker Compose, from the first release (phase 7). GitHub Pages is not used ([§14.4](#144-hosting)). (On 2026-11-26 it was GitHub Pages until the VPS) |
| D4 | Which language is at the root, and what are the addresses? | **Decided by the owner, 2026-11-26:** Romanian at the root (`/downloads/`), English under `/en/` (`/en/downloads/`); the slugs are English words in both. Translated slugs (`/descarcari/`) are possible later |
| D5 | Does the site pick the language for the visitor? | **Decided by the owner, 2026-11-26:** yes, by location, on the first page of a visit: Romania and Moldova get Romanian, anywhere else English; a pick in the menu always wins. By the browser's time zone; the IP address was put off on 2026-12-08 ([§7.3](#73-picking-the-language-by-location)) |
| D6 | The game's name? | **Decided by the owner, 2026-11-26:** Romanian Whist in English, Whist in Romanian |
| D7 | Where does a download button go? | To the file of the latest release, from the build's release data; to the releases page when that file is missing |
| D8 | Which system do the OS switches start on? | **Decided by the owner, 2026-11-26:** Linux for a Linux visitor; Windows for everyone else, a Mac and an iPad included, as the mock-up does. They never start on macOS, so that most people don't install the experimental builds; a Mac user picks it themselves ([§6.3](#63-downloads)) |
| D9 | How does a new release reach the site? | A daily job publishes the image again when a client has released, and the owner then updates the server by hand, with two commands (**decided by the owner, 2026-12-08**; [§14.6](#146-ci-and-automation)). A trigger from the client repositories later, if wanted |
| D10 | The GIFs? | Short muted looping videos with a poster, not playing by themselves under reduced motion |
| D11 | Analytics? | **Decided by the owner, 2026-12-27:** the owner's own Rybbit, without cookies: page views and the links followed to other sites, off unless `RYBBIT_SITE_ID` and `RYBBIT_SCRIPT_URL` are set when the container starts; About's Credits say so when it is on ([§12](#12-security-and-privacy)) |
| D12 | Branches? | **Decided by the owner, 2026-11-26:** stacked: `master`, a feature branch, a branch per phase off it; phases merge into the feature branch, the feature branch into `master`; releases are tags. Since the release, a branch off `master` ([§15.1](#151-branches-and-tags)) |
| D13 | The header on a phone? | The links fold behind a Menu button at 880 px and below, as in the mock-up; the logo and the language menu stay |
| D14 | Credits? | **Decided by the owner, 2026-12-02:** a short Credits section at the end of About, "Mulțumiri" in Romanian: the card art, the fonts, the portraits (the tools named as the desktop README names them), and the Android robot. Google's sentence ("reproduced or modified from work created and shared by Google and used according to terms described in the Creative Commons 3.0 Attribution License") stays in English on both pages. Three links: the card art, the fonts' licence and Creative Commons'. DB-IP's credit, if the language is ever picked by IP address with it ([§6.5](#65-about)) |
| D15 | Versions and releases? | `package.json`'s version, tags on `master` checked against it, the image published per tag, `CHANGELOG.md` from 1.0.0 ([§14.2](#142-versions-tags-and-the-changelog)) |
| D16 | Where does "Report a problem" go? | The desktop client's issues, as in the mock-up. The alternative is a short page that lists each repository's issues |
| D17 | macOS? | **Decided by the owner, 2026-11-26:** both clients' macOS builds are labelled experimental, with a warning that also names what they need (Apple Silicon, macOS 26 or later), so that only people who know what they're doing install them ([§6.3](#63-downloads)) |
| D18 | Show each file's SHA-256? | Yes, small, under File, copied from GitHub's digest |
| D19 | Structured data (JSON-LD)? | Yes, one `VideoGame` on Home |
| D20 | Versions? | **Decided by the owner, 2026-11-26:** the latest of everything, unless there is a good reason, written down ([§3.1](#31-always-the-latest-versions)) |
| D21 | The feature branch's name? | `site/v1` |
| D22 | How does each phase run? | **Decided by the owner, 2026-11-26:** [§15.2](#152-how-each-phase-runs) |
| D23 | If the language is ever picked by IP address, how is the country known, and where is the language decided? | **Decided by the owner, 2026-11-26, and put off with the feature itself on 2026-12-08:** a same-origin `/country` endpoint from Caddy with a GeoIP module, asked by the same script, so there is no cookie and one set of rules. Whoever builds it picks the database: DB-IP Lite Country (CC BY 4.0, no key) or MaxMind GeoLite2 (a free key) ([§7.3](#73-picking-the-language-by-location)) |
| D24 | Which of the desktop client's two Linux files does the site offer? | **Decided by the owner, 2026-12-01:** both, from a split button: the button downloads the AppImage, and an arrow at its end opens a list of the AppImage, then the tarball (M19, [§6.3](#63-downloads)) |
| D25 | Where is the game, once the site has its domain? | **Decided by the owner, 2026-12-08, and done that day:** at `online.ewhist.ro`. `play.` and `game.` lead to it in English, `joaca.` and `joc.` in Romanian, by a redirect that asks for the language (`?lang=`); `whist.akdscloud.eu` leads to it too. The site's Play Online links ask for the page's language ([§14.4](#144-hosting)) |

---

## 18. References

**This repository**

- `docs/site-mockup/`: the mock-up, its README, its pictures and its source.
- The design canvas, for the owner: <https://claude.ai/artifact/2wC9URywqdnL7YrbPTKVSU>.

**The other repositories**

- `romanian_whist_desktop`: `README.md` (features, the computer players, the download table,
  credits); `docs/readme/` (the screenshots); `i18n/romanian_whist_desktop_ro_RO.ts` (the Romanian
  words); `CLAUDE.md` (the end-of-phase comparisons this repository's `CLAUDE.md` follows).
- `romanian_whist_terminal`: `README.md` and `docs/readme/`; `.github/dependabot.yml`.
- `romanian_whist_web`: `README.md`; `docs/page-plan.md` (the plan this one is modelled on);
  `.github/workflows/ci.yml` (the CI this one is modelled on); `deploy/Caddyfile` (the headers
  [§12](#12-security-and-privacy) starts from) and `Dockerfile` (the build under `nice`); the look
  page ([§9.2](#92-the-browser-screenshots)); `public/` (the cards and the felt);
  `tools/make_icons.py`.
- `romanian_whist_desktop#64` and `romanian_whist_terminal#55`: the macOS and Ubuntu requirements
  ([§6.3](#63-downloads)).
- `romanian_whist_engine`: `docs/RULES.md`, the rules the About page summarises.
- `romanian_whist_server`: `docs/server-plan.md` §13, the review procedure.

**Outside**

- Astro's documentation: internationalisation routing, images (`astro:assets`),
  `build.inlineStylesheets` and how scripts are built, `@astrojs/sitemap`, deploying to GitHub
  Pages.
- The language by IP address, if it is built: Caddy's `xcaddy` and the `caddy-maxmind-geolocation` module; the DB-IP Lite Country and
  MaxMind GeoLite2 country databases and their licences.
- The browser's `Intl.DateTimeFormat().resolvedOptions().timeZone`, which the language script reads.
- GitHub's REST API: [the latest release](https://docs.github.com/en/rest/releases/releases#get-the-latest-release).
- WAI-ARIA Authoring Practices: the disclosure (the menus) and the modal dialog (the viewer).

---

## 19. Left to do

Everything a finished phase left open, in one place, so that it is not only in that phase's
outcome. Last brought up to date on 2026-12-09, when phase 7 closed, a day after the site went
live.

**How the list is kept.** When a phase closes, the commit that writes its outcome also adds what
the phase leaves open here, and takes out what it settled
([§15.2](#152-how-each-phase-runs)). An item leaves the list when it is done, or when the owner
says it will not be done. "Left by" names the phase whose outcome has the details. Every phase
is complete now, so nothing here waits for one: work that comes up is planned from this list.

### Waiting for the owner's word

Each is small, and the owner can settle any of them at any time.

| What | Left by | The choice |
|---|---|---|
| Downloads' first note says "tot ce îi trebuie jocului e în arhivă" in Romanian, and the AppImage and the terminal's files are not archives. It is the mock-up's sentence; the English one says "in the download" | Phase 3 | Keep it, or the owner gives another sentence |
| In the viewer, on a phone held on its side, Close scrolls away with the picture. A tap on the dark ground still closes it | Phase 4 | Leave it, or keep Close in view while the viewer scrolls |
| A clip's pause button is 46 px whole, and the viewer's round buttons are 48 and 52 px whole | Phase 4 | Leave it, or make them alike |
| On About, the computer players' table's box is a keyboard stop at every width, though it scrolls only when a visitor has enlarged the text (M22). Tab lands on a table with nothing to scroll. Both reviews named it, and the owner kept it as the safety net | Phase 5 | Leave it, or a small script that makes it a stop only while it scrolls, which would be About's first script |
| A full browser run asks github.com whether every download file answers (`check_downloads.mjs`, the smoke script and the tests). After about ten runs in one day GitHub refused some requests from the owner's network for a while ("abuse detection"), the owner's phone included; the runs are the likely cause | Phase 5 | Leave it, or skip that check in local runs and keep it in CI |
| In the viewer, a full-size screenshot that fails to load shows its caption and no picture, with no sign of the failure. The viewer never had a failed state, and with M24 it lost the alternative text that Chromium and Firefox drew in the picture's place | Phase 6 | Leave it, or a short line where the picture would be, which needs the owner's words in both languages |
| In Firefox, after Enter on the phone menu's Play Online, the Menu button has the focus and no ring: the new tab has the focus when the script moves it. Chromium and WebKit draw the ring | Phase 6 | Leave it, or have the script tell a key press from a touch |
| There is no web manifest, and the 192 and 512 px icons in `public/` are linked from nowhere | Phase 6 | Leave them, add a manifest that names them, or take the two icons out |
| CI downloads Chromium and its system packages on every run, in both jobs that run the browser tests (`npx playwright install --with-deps chromium`). When Ubuntu's mirror is slow the job passes its 20 minutes and is cancelled with every test passing: it happened once, when the download took 15 minutes. The tests themselves took between 6 and 11 minutes on the day of the release | Phase 7 | Keep the browser and its packages in CI's cache, or run the tests in Playwright's own image. Until then, run a cancelled job again |
| The Dockerfile asks for `SITE_URL` above `npm ci`, so that a missing address fails at once. The cost is that the install runs again whenever the address differs, as it does in the `publish` job and the daily refresh, against npm's mounted cache. Phase 7 was to weigh it and did not | Phases 1 and 7 | Leave it, or put the check in a stage of its own |
| Bing Webmaster Tools does not have the sitemap. Google Search Console has it, since 2026-12-09 | Phase 7 | The owner adds the site there. Importing it from Google Search Console needs no DNS record; adding it by hand needs a CNAME record that Bing gives |

### Not tested, or not traced

| What | Left by | What it would take |
|---|---|---|
| **The daily refresh's schedule has never fired.** `refresh.yml` was due to run by itself on 2026-12-09 at 03:17 UTC, and GitHub made no run and gave no reason: the workflow is active and on `master`, and GitHub reported no incident. Run by hand it works, with and without `force`. The owner closed phase 7 with this open | Phase 7 | Look for a run of "Refresh the image" whose event is `schedule`, in the Actions tab. If none has come after a few days, change its time in a small pull request, which makes GitHub take the schedule in again. Until one has run, run it by hand after a client's release |
| On Downloads, the panel of a system whose file is missing has no test of its markup: the real releases have every file, and the unit tests don't draw components | Phase 3 | A build from a recorded answer with a file missing, and a browser test on it |
| On Downloads with macOS picked, the Desktop warning's first line breaks one word later than in the mock-up's picture, in a box of the same width. Phase 2 found the browser that drew the mock-up's pictures behind a difference of this kind | Phase 3 | Drawing the mock-up in the tests' browser, as `sections.spec` does for the pages |
| Two fixes of the viewer and the clips have no test: the rule that hides a closed viewer in a browser without `<dialog>`, and a clip acting on its newest crossing of the screen | Phase 4 | Nothing practical: Chromium can't show the first, and the second can't be forced |
| NVDA and VoiceOver have never read the site. Orca in Firefox, on the owner's desktop, and TalkBack in Brave, on the owner's Android phone, have, and the owner reported nothing to fix with either | Phases 6 and 7 | A Windows machine for NVDA; a Mac or an iPhone for VoiceOver; phase 6's checklist |
| A real Safari on iOS has never opened the site. Playwright's WebKit and Firefox ran the browser tests once, by hand, in phase 6, and not since; they are not in CI. The only real phone that has opened the site is the owner's, with Brave on Android | Phases 4 to 7 | An iPhone or an iPad for Safari. `BROWSERS=firefox,webkit` for the other two, after a change to a script or to the viewer |
| No browser opens a build under a base path any more: the build for GitHub Pages was the only one, and it is gone. `BASE_PATH` is still a setting, with its unit tests and the build's own check | Phase 7 | A browser run of a build made with a `BASE_PATH`, if the site is ever to be served under a path |
| `tools/make_og.mjs` does not always draw the same bytes: in about one run in six the Romanian picture came out 9 bytes larger, with 6 pixels of the card fan a few levels off | Phase 6 | Finding what differs between two runs, most likely when the picture is taken against when the cards are drawn. It matters only to someone who expects a redraw to leave no change |

### Waiting for something outside this repository

| What | Left by | When |
|---|---|---|
| The browser client's About does not link to the site. The five repositories' READMEs do | Phase 7 | With the browser client's next release (decided by the owner, 2026-12-09): the link, its Romanian text, the sheet's tests and pictures, and a new start of the game on the server |
| The terminal client's `master` asks for its three builds, and its CI skips a pull request that changes only `.md` files. So a pull request of its README alone can be merged only with the administrator's override, as `romanian_whist_terminal#56` was, after its builds had passed in a run started by hand | Phase 7 | If the owner wants it: a small change to that repository's CI |
| TypeScript is held at 6.0.3 | Phase 1 | When `@astrojs/check` accepts TypeScript 7. Each phase checks ([§3.1](#31-always-the-latest-versions)) |
| `package.json` overrides three packages under svgo, for their advisories | — | When svgo asks for versions without them, the overrides go ([§3.1](#31-always-the-latest-versions)) |
| About's rules, scoring and computer players are written by hand from the engine's `docs/RULES.md` and the desktop README. Nothing reads them when the site is built | Phase 5 | When either changes: compare them with About's text, whose sources are named in phase 5's outcome |

The things that wait for a reason of their own, such as the Android app, a news page and the
macOS requirement, are under [Later, when there is a reason](#later-when-there-is-a-reason).
