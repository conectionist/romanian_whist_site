#!/usr/bin/env python3
"""Copy the site's art and screenshots from the clients' repositories.

    python3 tools/import_assets.py [--web PATH] [--desktop PATH] [--terminal PATH] [--ref REF]
    python3 tools/import_assets.py --browser-shots [--web PATH] [--ref REF]

Each path names a checkout; without it, the one beside this repository. Every file is read from
--ref (origin/master by default) with `git show`, never from the working tree, so a checkout on
another branch or with local changes gives the same files. Nothing is fetched: update a checkout's
origin/master yourself first.

It writes the files into src/assets/, as they are, and src/assets/SOURCES.md, which names each
file, where it came from and the commit. The output is committed, so the tool runs again only when
a client's pictures change.

--browser-shots takes the browser client's four pictures instead, which the client has none of
committed. It exports --ref of the client and its server submodule into a temporary folder with
`git archive`, so the checkout is not touched, builds the client's look page there under nice
(this needs the network, for npm ci), and tools/browser_shots.mjs takes the pictures at 1920 x
1080 into src/assets/screenshots/browser-*.png. SOURCES.md then says how and from which commits.
"""

import argparse
import io
import os
import pathlib
import shutil
import subprocess
import sys
import tarfile
import tempfile

ROOT = pathlib.Path(__file__).resolve().parent.parent
ASSETS = ROOT / 'src' / 'assets'

CARDS = ['AS', 'KH', 'QC', 'JD', 'TS', 'AH']
DESKTOP = ['bidding', 'final-results', 'forehead-round', 'round-history', 'table-6-players', 'your-turn']
DESKTOP_RO = ['bidding', 'rules']
TERMINAL = ['bidding', 'final-results', 'forehead-round', 'menu', 'opponents', 'your-turn']
BROWSER = ['menu', 'hand-8-cards', 'sheet-online', 'sheet-lobby']
SERVER_SUBMODULE = 'libs/romanian_whist_server'
# What the browser pictures' part of SOURCES.md starts with: a run without --browser-shots keeps it.
BROWSER_HEADING = '## The browser client\'s screenshots'


def files():
    """Every file as (repository, path in it, path under src/assets/)."""
    for card in CARDS:
        yield 'web', f'public/cards/{card}.webp', f'cards/{card}.webp'
    yield 'web', 'public/cards/back.svg', 'cards/back.svg'
    yield 'web', 'public/table/felt.webp', 'textures/felt.webp'
    for name in DESKTOP:
        yield 'desktop', f'docs/readme/{name}.png', f'screenshots/desktop-{name}.png'
    for name in DESKTOP_RO:
        yield 'desktop', f'docs/readme/ro/{name}.png', f'screenshots/desktop-ro-{name}.png'
    for name in TERMINAL:
        yield 'terminal', f'docs/readme/{name}.png', f'screenshots/terminal-{name}.png'


def git(repo, *args):
    result = subprocess.run(['git', '-C', str(repo), *args], capture_output=True)
    if result.returncode != 0:
        sys.exit(f'git {" ".join(args)} failed in {repo}:\n{result.stderr.decode(errors="replace")}')
    return result.stdout


def export(repo, commit, folder, path=None):
    """The files of a commit, as a tree under folder, with no .git: git archive, unpacked here."""
    command = ['git', '-C', str(repo), 'archive', commit]
    if path:
        command.append(path)
    result = subprocess.run(command, capture_output=True)
    if result.returncode != 0:
        sys.exit(f'{" ".join(command)} failed:\n{result.stderr.decode(errors="replace")}')
    folder.mkdir(parents=True, exist_ok=True)
    with tarfile.open(fileobj=io.BytesIO(result.stdout)) as archive:
        archive.extractall(folder, filter='data')


def run(command, cwd, env):
    print(f'$ {" ".join(command)}  (in {cwd})', flush=True)
    if subprocess.run(command, cwd=cwd, env=env).returncode != 0:
        sys.exit(f'{" ".join(command)} failed.')


def browser_shots(web, ref):
    """Make the four look pictures of the browser client. Returns the lines SOURCES.md gets."""
    commit = git(web, 'rev-parse', ref).decode().strip()
    entry = git(web, 'ls-tree', commit, SERVER_SUBMODULE).decode().split()
    if len(entry) < 3 or entry[1] != 'commit':
        sys.exit(f'{ref} of {web} has no submodule at {SERVER_SUBMODULE}.')
    server = entry[2]
    work = pathlib.Path(tempfile.mkdtemp(prefix='whist-web-look-'))
    try:
        export(web, commit, work)
        # The submodule's own commit, read from its own repository inside the checkout.
        export(web / SERVER_SUBMODULE, server, work / SERVER_SUBMODULE)
        # The machine is in use: one thread for the image-free build, and the lowest priority.
        env = {**os.environ, 'UV_THREADPOOL_SIZE': '2', 'WHIST_WEB_COMMIT': commit[:7]}
        run(['nice', '-n', '19', 'npm', 'ci', '--no-audit', '--no-fund'], work, env)
        run(['nice', '-n', '19', 'npx', 'vite', 'build', '--mode', 'look'], work, env)
        out = ASSETS / 'screenshots'
        run(['nice', '-n', '19', 'node', str(ROOT / 'tools' / 'browser_shots.mjs'), '--dir', str(work), '--out', str(out)], ROOT, env)
    finally:
        shutil.rmtree(work, ignore_errors=True)
    rows = [f'| `screenshots/browser-{name}.png` | {(out / f"browser-{name}.png").stat().st_size:,} |' for name in BROWSER]
    return [
        BROWSER_HEADING,
        '',
        'Made by `python3 tools/import_assets.py --browser-shots`. The client commits no screenshots, so',
        'this builds its look page, which draws the game from fixtures with no server, from a clean',
        'export of the commits below, and takes `look.html?shot=menu`, `hand-8-cards`, `sheet-online`',
        'and `sheet-lobby` in Chromium at 1920 x 1080.',
        '',
        '| Repository | Commit |',
        '|---|---|',
        f'| `romanian_whist_web` | `{commit}` |',
        f'| `romanian_whist_server` (its submodule `{SERVER_SUBMODULE}`) | `{server}` |',
        '',
        '| File | Bytes |',
        '|---|---|',
        *rows,
        '',
    ]


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    for name in ('web', 'desktop', 'terminal'):
        parser.add_argument(f'--{name}', type=pathlib.Path, default=ROOT.parent / f'romanian_whist_{name}')
    parser.add_argument('--ref', default='origin/master')
    parser.add_argument('--browser-shots', action='store_true')
    args = parser.parse_args()

    sources = ASSETS / 'SOURCES.md'
    old = kept = ''
    if sources.is_file():
        old = sources.read_text(encoding='utf-8')
        if BROWSER_HEADING in old:
            kept = old[old.index(BROWSER_HEADING):]

    if args.browser_shots:
        if not args.web.is_dir():
            sys.exit(f'There is no {args.web}: pass --web PATH.')
        section = '\n'.join(browser_shots(args.web, args.ref))
        text = old[:old.index(BROWSER_HEADING)] if kept else old.rstrip('\n') + '\n\n'
        sources.write_text(text + section, encoding='utf-8')
        print(f'{len(BROWSER)} pictures written into {ASSETS.relative_to(ROOT)}/screenshots, and SOURCES.md.')
        return

    repos = {'web': args.web, 'desktop': args.desktop, 'terminal': args.terminal}
    for name, repo in repos.items():
        if not repo.is_dir():
            sys.exit(f'There is no {repo}: pass --{name} PATH.')
    commits = {name: git(repo, 'rev-parse', args.ref).decode().strip() for name, repo in repos.items()}

    rows = []
    for name, source, target in files():
        data = git(repos[name], 'show', f'{commits[name]}:{source}')
        path = ASSETS / target
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(data)
        rows.append(f'| `{target}` | `romanian_whist_{name}` | `{source}` | {len(data):,} |')

    lines = [
        '# Where these files come from',
        '',
        'Written by `tools/import_assets.py`: run it again to refresh them, and do not edit this file.',
        'Each file is a copy, unchanged, of the one named, at the commit below.',
        '',
        '| Repository | Commit |',
        '|---|---|',
        *[f'| `romanian_whist_{name}` | `{commit}` |' for name, commit in commits.items()],
        '',
        '| File | Repository | Path there | Bytes |',
        '|---|---|---|---|',
        *rows,
        '',
        'The cards are [Vector Playing Cards](https://opengameart.org/content/playing-cards-vector-png) by',
        'Byron Knoll, in the public domain, as the desktop client ships them. The card back and the felt',
        'are the browser client\'s.',
        '',
    ]
    text = '\n'.join(lines)
    if kept:
        text += '\n' + kept
    sources.write_text(text, encoding='utf-8')
    print(f'{len(rows)} files written into {ASSETS.relative_to(ROOT)}, and SOURCES.md.')


if __name__ == '__main__':
    main()
