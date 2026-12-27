# Romanian Whist website

The website of [Romanian Whist](https://en.wikipedia.org/wiki/Romanian_whist), the trick-taking
card game where you say exactly how many tricks you will take, then take exactly that many. It
introduces the game and sends people to it: to play online, to download a client, to see it and to
learn the rules. It has four pages, Home, Downloads, Screenshots and About, in Romanian, the
default, and English. A visitor from outside Romania and Moldova is sent to the English pages.

![The home page, from the mock-up](docs/site-mockup/screenshots/en-home.jpg)

**Status:** released, as version 1.0.0, at <https://ewhist.ro/>. The four pages are built and
finished: Home, Downloads, Screenshots and About, in both languages and the choice between them,
with their sharing pictures and tags, `robots.txt`, structured data and the content-security-policy
in every page, and walked by keyboard, with reduced motion and at six widths.
[`CHANGELOG.md`](CHANGELOG.md) says what each version brought.

- [`docs/site-plan.md`](docs/site-plan.md) is the plan: the technology, every page, and the phases
  that build it.
- [`docs/site-mockup/`](docs/site-mockup/README.md) is the design the site is built to, with a
  picture of every page in both languages.

It is a static site, built with [Astro](https://astro.build/) and TypeScript, for wide windows and
phones alike. It runs in Docker, as Caddy serving the built pages, with Docker Compose, and is
published from the owner's server, at `ewhist.ro`.

The game is called Romanian Whist in English and Whist in Romanian. The site's Romanian pages are at
the root (`/downloads/`) and its English pages under `/en/` (`/en/downloads/`).

## Building and running

### With Docker alone

Nothing but Docker is needed. Build one image at a time.

| Command | Does |
|---|---|
| `docker compose build site`, then `docker compose up site` | The site as it is deployed, Caddy serving the built pages, at <http://127.0.0.1:8000> |
| `docker compose --profile dev up dev` | The dev server, at <http://127.0.0.1:4321>, reloading as files change |

- **Another port:** `SITE_PORT=8001 docker compose build site` and the same for `up` (the pages name
  themselves by the address they are built with), or `DEV_PORT=4400` for the dev server.
- **The commit in the footer:** the image's build has no git history to ask, so it is told:
  `SITE_COMMIT=$(git rev-parse --short HEAD) docker compose build site`.
- **The dev server runs as you,** not as root, so it leaves no root-owned file in the checkout. It
  takes your user from `UID` and `GID`, and 1000 for each when they are unset. Most shells don't
  export `UID`, so a user other than 1000 runs `export UID GID=$(id -g)` first, or puts both in a
  `.env` file beside `compose.yaml`. The packages live in a Docker volume, `node_modules`, not in
  the checkout: a one-shot service, `dev-modules`, gives that volume to your user before the dev
  server starts, since Docker makes a new volume root's. It also makes the empty `node_modules`
  folder the volume is mounted on, as yours: Docker would make a missing one as root. npm's cache and the user's home are in
  the container's `/tmp`. The container may use two processors at most.
- **Any other image build** needs its address: `docker build --build-arg
  SITE_URL=https://the.site.address .` fails without one, because the canonical links, the
  `hreflang` links and the sitemap are made from it.
- **The release data** (below) is read from GitHub by the image's build. A token raises GitHub's
  limit of requests an hour, and goes in as a BuildKit secret, never a build argument:
  `GITHUB_TOKEN=$(gh auth token) docker compose build site` (compose takes it from the shell, and
  builds without one when it is unset), or `docker build --secret id=github_token,env=GITHUB_TOKEN`.
  Docker keeps the build's layer, which nothing in the checkout shows to be out of date after a new
  release: `RELEASES_REFRESH=$(date +%s) docker compose build site` makes it read them again.

### On a server

The published image, `ghcr.io/conectionist/romanian_whist_site`, runs behind a proxy that holds ports
80 and 443 and the HTTPS certificates, as another Caddy does on the owner's server. That proxy runs
on the machine's own network, so the site's container listens on the loopback address, where only
the proxy reaches it. In the site's own folder on the server, put `deploy/docker-compose.yml` and a
`.env` made from `deploy/.env.example`, which names the settings:

- `SITE_TAG`, the image to run: the line of the newest version, such as `1.0`. It follows that
  version's patch releases and the image's daily refresh with the same two commands, and `.env` does
  not change for them. A version that is no longer the newest is not refreshed, so when a new minor
  version is released (1.1.0), `SITE_TAG` moves to its line (`1.1`);
- `SITE_LISTEN`, the address the site listens on, `127.0.0.1:8081` unless it is set. Keep it on
  `127.0.0.1`, and change the port if that one is taken;
- `RYBBIT_SITE_ID` and `RYBBIT_SCRIPT_URL`, both optional, which turn on
  [visit statistics](#visit-statistics).

Then `docker compose pull && docker compose up -d`, and the same two commands each time the image is
new. The proxy's Caddyfile gets two blocks. The lines the first needs are in
`deploy/examples/ewhist.caddy`, which CI runs a stock Caddy with, in front of the image:

```
ewhist.ro {
	header -Via
	reverse_proxy 127.0.0.1:8081
}

www.ewhist.ro {
	redir https://ewhist.ro{uri} permanent
}
```

`header -Via` is there because a Caddy that proxies adds `Via: 1.1 Caddy` to every answer, and the
site says nothing of what serves it. The site sends its own headers, so the proxy adds no other.
Check it with `node tools/smoke.mjs --url https://ewhist.ro`.

### Visit statistics

The site can have its visits counted by your own Rybbit, with no cookies.
It is off unless both of these are set, in the `.env` file beside the compose file, or in the shell:

| Variable | Is |
|---|---|
| `RYBBIT_SITE_ID` | The site's ID, from Rybbit's dashboard: letters, digits, `_` and `-` |
| `RYBBIT_SCRIPT_URL` | The address of Rybbit's script: `https://`, a host, an optional port and a path ending in `/script.js`, such as `https://rybbit.example.org/api/script.js`. No query, quotes or spaces |

Then `docker compose up -d`, which makes the container again. They are read when it starts, so changing
them needs no new image. `compose.yaml` passes them on too, to try it on this machine.

A server that already runs the site needs more than the two variables. Download
`deploy/docker-compose.yml` again, which passes them to the container, and run an image that reads
them, from 1.1.0 on: a `SITE_TAG` pinned in `.env` to an older one, such as `1.0`, has to be raised
first. Then `docker compose pull && docker compose up -d`.

- **What happens.** The site's Caddy answers `/analytics.json` with the two values, and allows
  Rybbit's origin, and only that, in the policy's `script-src` and `connect-src`. A page asks for it
  once it has loaded, then adds Rybbit's script, and About's Credits say that visits are counted,
  and where. With the variables unset, `/analytics.json` answers `null`, the policy is as it is
  without analytics, and the pages ask nobody else for anything.
- **What is counted.** The pages opened, the links to other sites followed, the site the visitor
  came from, the browser and its language, the system, the screen size and, from the IP address, the
  approximate location and internet provider. In Rybbit's dashboard, leave the site's other options
  off: session replay, feature flags, error, button, copy and form tracking, web vitals, "Track IP
  Address" and URL fragment tracking. About speaks of none of them, and feature flags would also keep
  an id in the browser. Turn "User ID Salting" on: without it Rybbit gives a visitor the same ID on
  every visit, made from the IP address and browser, which About doesn't say. The cost is that people
  who come back on another day count as new.
- **When Rybbit is down, slow or broken,** the site is not affected: nothing of it starts before a
  page has loaded and nothing on the page waits for it. Most failures leave a warning in the browser's
  console; a host that hangs gives none until the browser gives up. Visits are counted again from the
  next page once Rybbit is back. The container never contacts Rybbit, so its state cannot stop it
  from starting.
- **A wrong value,** such as only one of the two, or an `http://` address, never stops the
  container. Analytics stays off, the policy is as it is without it, `/analytics.json` answers
  `"invalid"` and the browser's console says so. `curl https://ewhist.ro/analytics.json` shows which
  of the three it is: the two values, `null` or `"invalid"`.
- **Where a visitor came from.** The language script may move a visitor to the other language's page
  before Rybbit starts, so it keeps the referrer for the next page. The links to the game send the site's origin,
  `https://ewhist.ro/`, so that the game's statistics can tell; no other link sends a referrer.

A host that only serves the built pages answers `/analytics.json` with the `null` the build ships,
so analytics is off there.

### The daily refresh

The release data is read when the image is built, so a client's new release reaches the site only in
a new image. `.github/workflows/refresh.yml` runs once a day, at 03:17 UTC, and by hand from the
Actions tab, where **force** builds even when nothing is new:

1. It finds the newest version tag, `v1.0.0` and so on, and takes that tag's code.
2. It runs the published image of that version and runs `tools/check_downloads.mjs` against it,
   which exits 0 when every link is the latest release's and 20 when a link or a file is wrong, as
   the links are when a client has released since the image was built. Any other code means it could
   not check (a page, GitHub or a file gave no answer that says anything, or the tool itself failed),
   and then the run fails and builds nothing.
3. On 20, the version's image is built again, strictly (`RELEASES_STRICT=1`), tried with the smoke
   script and the download check, and only then pushed as `X.Y.Z` and `X.Y`, both of the newest
   version. An older version is not refreshed any more.
4. On 0, it looks at the live site with the same tool. Exit 20 fails the run with the reminder to
   update the server, since GitHub writes to the owner about a failed run, and any other code fails
   it with a message that the site could not be checked, which does not say it is behind.

The server does not update itself. After a refresh, in the site's folder on the server:
`docker compose pull && docker compose up -d`.

The job's summary says which of these happened, and lists every file of both releases. Nothing runs
before the repository variable `SITE_URL` is set, or before the first version is released. GitHub
turns a scheduled workflow off after 60 days with no activity in the repository: a push now and then
keeps it on, and once it is off the Actions tab has a button that turns it back on.

### After a client's release

The Downloads page shows the latest release of the desktop and the terminal client, as it was when
the image was built, and nothing in this repository changes for a new one.

1. The daily refresh builds the image again by itself, or **Run workflow** on the refresh in the
   Actions tab does it at once. A failed run says why: a strict build refuses a release that lacks
   a file the page expects, or names one differently, and the mapping to change is in
   `src/data/release-files.ts`.
2. On the server, in the site's folder: `docker compose pull && docker compose up -d`.
3. Check the live site: `node tools/check_downloads.mjs --url https://ewhist.ro`.

### With Node

Node 22.23.4 or later (CI and the image use 26), then `npm ci`.

| Command | Does |
|---|---|
| `npm run dev` | The dev server at <http://localhost:4321> |
| `npm run check` | The types, in `.astro` and `.ts` files |
| `npm test` | The unit tests |
| `npm run build` | Builds into `dist/`, then checks every link, each page's twin in the other language, that only the links to the game send a referrer, that nothing is inline, each head (the policy and the referrer policy first, then the sharing tags, and none on a 404 page), `robots.txt` and the structured data, and then each page's weight and each clip's size |
| `npm run preview` | Serves `dist/` |
| `npm run e2e` | Builds once, then runs the browser tests. `npx playwright install chromium` once first |
| `npm run shots` | Takes the pictures that are compared with the mock-up's, into `build/shots/`. It needs Python 3 with Pillow |
| `node tools/make_og.mjs` | Takes the two sharing pictures, `public/og/ro.jpg` and `public/og/en.jpg`, from two pages that only the dev server has, `src/og/`. It starts and stops the dev server, and needs Chromium. Run it again, and commit the pictures, when Home's title or tagline changes |
| `npm run releases:update` | Refreshes `src/data/releases.fallback.json`, the answer the build uses when GitHub can't be asked |
| `npm run check:downloads` | Checks the built Downloads pages against GitHub: every download link is a file of the latest release, with its size and digest, and answers. It needs the network. `node tools/check_downloads.mjs --url http://127.0.0.1:8000` checks a running site. It exits 0 when all is right and 20 when a link or a file is wrong (a file that answers 404 or 410, or with another length); any other code means it could not check, as when GitHub refuses a request |

Every script runs Astro through `tools/astro.mjs`, which caps the image step at two threads, so a
build doesn't take every core, and gives the build a local address (`SITE_URL`,
`http://localhost:4321`), base path (`BASE_PATH`, `/`) and commit (`SITE_COMMIT`) unless they are
set. A bare `astro build` fails for want of `SITE_URL`.

On a machine someone is using, run the heavy ones under `nice`, with few workers, one at a time:

```
nice -n 19 npm run build
nice -n 19 npx vitest run --maxWorkers=2
nice -n 19 npm run e2e
```

The browser tests start their own server on port 4391, so they run while the dev server
is up; `SITE_PORT` chooses another. To run them against the image instead, with the container up:
`SITE_URL=http://127.0.0.1:8000 npx playwright test --config playwright.docker.config.ts`, and
`node tools/smoke.mjs --url http://127.0.0.1:8000` checks its pages, 404 pages, headers and caching.

The browser tests run in Chromium. To try them in Playwright's Firefox or WebKit as well, by hand and not
in CI, install them once, `npx playwright install firefox webkit`, and name them: `BROWSERS=firefox
npx playwright test --project=firefox`, or `BROWSERS=webkit` and `--project=webkit` (`BROWSERS=firefox,webkit`
adds both). Without `BROWSERS` the tests run in Chromium alone. The accessibility and size specs stay
in Chromium.

Astro starts `dev` and `preview` in the background when a coding agent runs them: `npx astro dev
stop` and `npx astro preview stop` stop such a server.

### The release data

The Downloads page links the files of the latest release of the desktop and the terminal client, and
names its version and day. The build reads them from GitHub's API, once, and stops asking after ten
seconds.

| Variable | Does |
|---|---|
| `GITHUB_TOKEN` | Raises GitHub's limit of requests an hour from 60. Without it, or empty, the build asks with no token. `GITHUB_TOKEN=$(gh auth token) npm run build` |
| `RELEASES_STRICT=1` | Makes the build fail when it had to use the fallback or a file is missing, instead of publishing a page that sends visitors to GitHub's releases page. The published image's build sets it |
| `RELEASES_API_URL` | Another address for the API. A closed port makes the build use the fallback, which is how that is tested |

The image's build takes `RELEASES_STRICT` and `RELEASES_API_URL` as build arguments, beside
`RELEASES_REFRESH`. CI builds the image's first stage strictly with a closed port as the API, and
that build must fail.

When GitHub can't be asked, or answers badly, the build uses `src/data/releases.fallback.json`, the
last good answer, for that client, says so in its log and in a CI job's summary, and marks the
cards (`data-release-source="fallback"`). A file the release doesn't have leaves its system's
button pointing at the releases page. `npm run releases:update` refreshes the fallback, and writes
nothing if a release lacks a file.

### The pictures and the icons

`python3 tools/import_assets.py` copies the cards, the felt and the clients' screenshots from
checkouts of the other repositories beside this one, at their `origin/master`, and writes
`src/assets/SOURCES.md`. `python3 tools/import_assets.py --browser-shots` takes the browser client's
four pictures, which it has none of committed: it exports the client's `origin/master` and its
server submodule into a temporary folder (the checkout is not touched), builds the client's look
page there with `npm ci` (so it needs the network) and photographs it with Playwright's Chromium.
`python3 tools/import_assets.py --clips` makes the three clips of the Screenshots page from the desktop's
and the terminal's `gameplay.gif` (and the desktop's Romanian one) with ffmpeg, through `tools/make_clips.sh`.
`node tools/make_icons.mjs` makes the icons in `public/` from `public/favicon.svg`. The outputs are
committed, so none of the tools runs in a build.

## The game

Each client is its own repository, and all of them are built on one engine:

| Repository | What it is |
|---|---|
| [`romanian_whist_engine`](https://github.com/conectionist/romanian_whist_engine) | The rules, the scoring and the computer players |
| [`romanian_whist_desktop`](https://github.com/conectionist/romanian_whist_desktop) | The desktop client, for Windows, Linux and macOS |
| [`romanian_whist_terminal`](https://github.com/conectionist/romanian_whist_terminal) | The terminal client |
| [`romanian_whist_server`](https://github.com/conectionist/romanian_whist_server) | The game server for online tables |
| [`romanian_whist_web`](https://github.com/conectionist/romanian_whist_web) | The browser client, played at <https://online.ewhist.ro> |

## License

The website is licensed under the [GNU Affero General Public License v3.0](LICENSE).

The card art is [Vector Playing Cards](https://opengameart.org/content/playing-cards-vector-png)
by Byron Knoll, in the public domain. The fonts, Playfair Display, Cormorant Garamond and Alegreya
Sans, are under the SIL Open Font License.
