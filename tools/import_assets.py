#!/usr/bin/env python3
"""Copy the site's art and screenshots from the clients' repositories.

    python3 tools/import_assets.py [--web PATH] [--desktop PATH] [--terminal PATH] [--ref REF]
    python3 tools/import_assets.py --browser-shots [--web PATH] [--ref REF]
    python3 tools/import_assets.py --clips [--desktop PATH] [--terminal PATH] [--ref REF]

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

--clips makes the three clips of the Screenshots page instead. It reads each client's gameplay.gif
from --ref with `git show`, and tools/make_clips.sh turns it into a WebM, an MP4 and a poster in
src/assets/video/. The images' build has no ffmpeg, so the result is committed too. SOURCES.md
then names the GIFs, their commits and the sizes. Each of the three modes keeps the other two's
sections of SOURCES.md.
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
# What the parts of SOURCES.md that only their own mode writes start with: the other modes keep them.
BROWSER_HEADING = '## The browser client\'s screenshots'
CLIPS_HEADING = '## The clips'
EXTRA_HEADINGS = [BROWSER_HEADING, CLIPS_HEADING]
VIDEO = ASSETS / 'video'
# The clips: name, client, the GIF in its repository, then the rate and the two quality settings that
# keep the file small and its text sharp. The Romanian page's desktop clip is the client's Romanian one.
CLIPS = [
    ('desktop-gameplay', 'desktop', 'docs/readme/gameplay.gif', 12, 34, 28),
    ('desktop-ro-gameplay', 'desktop', 'docs/readme/ro/gameplay.gif', 12, 34, 28),
    ('terminal-gameplay', 'terminal', 'docs/readme/gameplay.gif', 10, 30, 24),
]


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


def probe(path, *entries):
    """What ffprobe reads of a file: the format's duration, or the entries of its video stream."""
    result = subprocess.run(['ffprobe', '-v', 'error', '-show_entries', ','.join(entries), '-of', 'csv=p=0', str(path)],
                            capture_output=True)
    if result.returncode != 0:
        sys.exit(f'ffprobe failed on {path}:\n{result.stderr.decode(errors="replace")}')
    return result.stdout.decode().strip()


def clips(repos, commits):
    """Make the three clips. Returns the lines SOURCES.md gets."""
    if shutil.which('ffmpeg') is None or shutil.which('ffprobe') is None:
        sys.exit('ffmpeg and ffprobe are needed for --clips.')
    version = subprocess.run(['ffmpeg', '-version'], capture_output=True).stdout.decode().split()[2]
    VIDEO.mkdir(parents=True, exist_ok=True)
    rows = []
    with tempfile.TemporaryDirectory(prefix='whist-clips-') as work:
        for name, client, source, fps, vp9_crf, x264_crf in CLIPS:
            gif = pathlib.Path(work) / f'{name}.gif'
            gif.write_bytes(git(repos[client], 'show', f'{commits[client]}:{source}'))
            run([str(ROOT / 'tools' / 'make_clips.sh'), str(gif), str(VIDEO / name), str(fps), str(vp9_crf), str(x264_crf)], ROOT, os.environ)
            seconds = float(probe(gif, 'format=duration'))
            rows.append(f'| `video/{name}` | `romanian_whist_{client}` | `{source}` | {gif.stat().st_size:,} | {seconds:.2f} | {fps} | '
                        f'{(VIDEO / (name + ".webm")).stat().st_size:,} | {(VIDEO / (name + ".mp4")).stat().st_size:,} | '
                        f'{(VIDEO / (name + "-poster.webp")).stat().st_size:,} |')
    used = sorted({client for _, client, *_ in CLIPS})
    return [
        CLIPS_HEADING,
        '',
        'Made by `python3 tools/import_assets.py --clips`, which reads each client\'s GIF from the commit',
        'below and has `tools/make_clips.sh` turn it into a WebM (VP9), an MP4 (H.264) and a WebP poster',
        f'of its first frame, with ffmpeg {version}. None has a sound track. The Romanian page\'s desktop',
        'clip is the desktop client\'s Romanian one.',
        '',
        '| Repository | Commit |',
        '|---|---|',
        *[f'| `romanian_whist_{client}` | `{commits[client]}` |' for client in used],
        '',
        '| Clip | Repository | GIF there | GIF bytes | Seconds | Frames per second | WebM bytes | MP4 bytes | Poster bytes |',
        '|---|---|---|---|---|---|---|---|---|',
        *rows,
        '',
    ]


def split_sections(text):
    """What SOURCES.md says before the sections of the single-mode kind, and each of those by its heading."""
    found = sorted((text.index(heading), heading) for heading in EXTRA_HEADINGS if heading in text)
    main = text[:found[0][0]] if found else text
    sections = {}
    for number, (start, heading) in enumerate(found):
        end = found[number + 1][0] if number + 1 < len(found) else len(text)
        sections[heading] = text[start:end].rstrip('\n') + '\n'
    return main.rstrip('\n') + '\n', sections


def join_sections(main, sections):
    """SOURCES.md from its main part and its extra sections, which keep one order whatever wrote them."""
    return '\n'.join([main, *[sections[heading] for heading in EXTRA_HEADINGS if heading in sections]])


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    for name in ('web', 'desktop', 'terminal'):
        parser.add_argument(f'--{name}', type=pathlib.Path, default=ROOT.parent / f'romanian_whist_{name}')
    parser.add_argument('--ref', default='origin/master')
    parser.add_argument('--browser-shots', action='store_true')
    parser.add_argument('--clips', action='store_true')
    args = parser.parse_args()
    if args.browser_shots and args.clips:
        sys.exit('Pass --browser-shots or --clips, not both.')

    sources = ASSETS / 'SOURCES.md'
    main_part, kept = split_sections(sources.read_text(encoding='utf-8')) if sources.is_file() else ('', {})

    if args.browser_shots:
        if not args.web.is_dir():
            sys.exit(f'There is no {args.web}: pass --web PATH.')
        kept[BROWSER_HEADING] = '\n'.join(browser_shots(args.web, args.ref))
        sources.write_text(join_sections(main_part, kept), encoding='utf-8')
        print(f'{len(BROWSER)} pictures written into {ASSETS.relative_to(ROOT)}/screenshots, and SOURCES.md.')
        return

    if args.clips:
        repos = {'desktop': args.desktop, 'terminal': args.terminal}
        for name, repo in repos.items():
            if not repo.is_dir():
                sys.exit(f'There is no {repo}: pass --{name} PATH.')
        commits = {name: git(repo, 'rev-parse', args.ref).decode().strip() for name, repo in repos.items()}
        kept[CLIPS_HEADING] = '\n'.join(clips(repos, commits))
        sources.write_text(join_sections(main_part, kept), encoding='utf-8')
        print(f'{len(CLIPS)} clips written into {VIDEO.relative_to(ROOT)}, and SOURCES.md.')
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
    sources.write_text(join_sections('\n'.join(lines), kept), encoding='utf-8')
    print(f'{len(rows)} files written into {ASSETS.relative_to(ROOT)}, and SOURCES.md.')


if __name__ == '__main__':
    main()
