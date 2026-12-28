# Changelog

What changed in each version of the Romanian Whist website, newest first, from 1.0.0, the first
version you can visit, at [ewhist.ro](https://ewhist.ro/).

<!--
For maintainers: the version lives in `package.json`. The pull request that bumps it adds a
`## X.Y.Z` section here for that version. Write it for visitors: what they see or can do, not what
changed in the code. CI fails a run without it. A section runs to the next line that starts with
two hashes and a space, so its own headings take three.
-->

## 1.1.1

**About describes the Reckoners as they play now.**

### Changed

- **The Reckoners in the computer players table:** in the apps' newest versions, no Reckoner plays a
  random card or bid any more, and Alpha imagines possible deals too. Beta settles for a good choice
  when there is one, Gamma plays the best one most of the time, and Delta always does. From Alpha to
  Delta, each plays stronger than the one before.

## 1.1.0

**The site can now count its visits, without cookies, and says so where it does.**

### Added

- **Visit statistics, without cookies:** visits can be counted with Rybbit, on a server of the
  site's own. Where they are, the Credits at the end of About say so, with the address they go to and
  everything that is recorded. The site works the same when that server is down or blocked.

### Changed

- **One script can now come from another address:** Rybbit's, and only where visits are counted.
  Everything else still comes from the site itself.
- **The links to the online game tell it that you came from this site,** and nothing more. Links to
  other sites still say nothing.

## 1.0.0

**The website of Romanian Whist: where to play the game, download it, see it, and learn its rules,
in Romanian and in English.**

### Added

- **Four pages in two languages:** Home, Downloads, Screenshots and About, in Romanian and in
  English, with a button in the header that switches between them.
- **The right language to start with:** Romanian in Romania and Moldova, English everywhere else,
  worked out in your browser from your time zone. A language you pick yourself wins.
- **Downloads that follow each client's latest release:** the desktop app for Windows, Linux and
  macOS, and the terminal app, with each file's size and SHA-256. It starts on your system.
- **Screenshots and clips:** 18 screenshots you can filter by version and open large, and two
  short clips of the game being played.
- **The rules and the computer players:** how a game goes, how it is scored, and what each of the
  nine computer players does.
- **No cookies, no tracking, and nothing loaded from other sites.**
- **Works without JavaScript and on phones:** every download is listed and every screenshot opens
  with scripts off. The pages fit a phone, work from the keyboard and with a screen reader, and
  keep still when your device asks for less motion.
