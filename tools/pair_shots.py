#!/usr/bin/env python3
"""Put each of the site's pictures beside the mock-up's picture of the same name.

    python3 tools/pair_shots.py [--shots DIR] [--mockup DIR]

--shots is where `npm run shots` wrote the pictures: without it, the build/shots/phase-N folder
with the highest N. --mockup is docs/site-mockup/screenshots. For each picture the mock-up has too,
it writes into the same folder

    compare-<name>.png          the site on the left and the mock-up on the right, each labelled
    compare-<name>-header.png   the top of the two, the site above the mock-up
    compare-<name>-footer.png   the foot of the two

for each gold title, from the measurements in gold-titles.json,

    compare-title-<name>.png    the title beside the mock-up's, with its lowest contrast on the felt
                                (only a page's h1 has a mock-up crop; the other headings stand alone)

and for each section of a page, from the boxes in sections.json,

    compare-<name>-<n>-<section>.png    the section of the site beside the mock-up's

and for each card of a page that has them (Downloads'), and the clips and the first tile of each
client of Screenshots, from the same boxes,

    compare-<name>-card-<n>-<card>.png  the card of the site beside the mock-up's

A picture the mock-up has none of, such as a 404 page, stands alone and is left as it is.

Needs Pillow.
"""

import argparse
import json
import pathlib
import re
import sys

from PIL import Image, ImageDraw, ImageFont

ROOT = pathlib.Path(__file__).resolve().parent.parent

LABEL_HEIGHT = 44
GUTTER = 12
BACKGROUND = (24, 18, 12)
TEXT = (241, 230, 204)

# How much of the top and the foot of a page the close-ups show, in CSS pixels: wide, and on a phone.
HEADER_HEIGHT = {'wide': 200, 'phone': 150}
FOOTER_HEIGHT = {'wide': 520, 'phone': 1000}
# The pictures of an open menu are small already, and have no footer. The two Downloads pictures
# are the top of the page, 1250 px of it, and stop short of the footer too. The two of the open
# viewer are the window and no more.
MOMENTS = {'en-language-menu', 'en-menu-phone', 'en-downloads-linux', 'en-downloads-macos',
           'en-screenshot-viewer', 'en-screenshot-viewer-phone'}
# Screenshots has 18 tiles, and a close-up of each would be a pile of pictures: the first of each client is enough.
TILE = re.compile(r'^(desktop|browser|terminal)-(\d+)$')
# The margin around a card in its close-up, in CSS pixels.
MARGIN = 14


def label_font():
    try:
        return ImageFont.load_default(size=26)
    except TypeError:
        return ImageFont.load_default()


def labelled(picture, label):
    sheet = Image.new('RGB', (max(picture.width, 10), picture.height + LABEL_HEIGHT), BACKGROUND)
    ImageDraw.Draw(sheet).text((8, 8), label, fill=TEXT, font=label_font())
    sheet.paste(picture, (0, LABEL_HEIGHT))
    return sheet


def side_by_side(pictures):
    """Labelled pictures in a row."""
    sheets = [labelled(picture, label) for picture, label in pictures]
    width = sum(sheet.width for sheet in sheets) + GUTTER * (len(sheets) - 1)
    row = Image.new('RGB', (width, max(sheet.height for sheet in sheets)), BACKGROUND)
    x = 0
    for sheet in sheets:
        row.paste(sheet, (x, 0))
        x += sheet.width + GUTTER
    return row


def stacked(pictures):
    """Labelled pictures one above the other, for strips as wide as the page."""
    sheets = [labelled(picture, label) for picture, label in pictures]
    height = sum(sheet.height for sheet in sheets) + GUTTER * (len(sheets) - 1)
    column = Image.new('RGB', (max(sheet.width for sheet in sheets), height), BACKGROUND)
    y = 0
    for sheet in sheets:
        column.paste(sheet, (0, y))
        y += sheet.height + GUTTER
    return column


def latest_phase():
    phases = [path for path in (ROOT / 'build' / 'shots').glob('phase-*') if path.is_dir()]
    if not phases:
        sys.exit('There is no build/shots/phase-N: run npm run shots first.')
    return max(phases, key=lambda path: int(re.sub(r'\D', '', path.name) or 0))


def pair_sections(shots, mockup_dir):
    """Cut each section of each page out of the two pictures, by the boxes sections.json holds."""
    path = shots / 'sections.json'
    if not path.is_file():
        return 0
    count = 0
    for page in json.loads(path.read_text())['pages']:
        name, scale = page['name'], page['scale']
        site_path, mockup_path = shots / f'{name}.png', mockup_dir / f'{name}.jpg'
        if not (site_path.is_file() and mockup_path.is_file()):
            continue
        site = Image.open(site_path).convert('RGB')
        mockup = Image.open(mockup_path).convert('RGB')
        arrange = side_by_side if name.endswith('-phone') else stacked
        for section in page['sections']:
            # The header and the footer have their own close-ups, at the top and the foot of the page.
            if section['n'] == 0 or section['site'] is None or section['mockup'] is None:
                continue
            crops = []
            for label, picture, box in (('site', site, section['site']), ('mock-up', mockup, section['mockup'])):
                top = max(0, int(box['y'] * scale))
                bottom = min(picture.height, int((box['y'] + box['height']) * scale) + 1)
                crops.append((picture.crop((0, top, picture.width, bottom)), label))
            arrange(crops).save(shots / f'compare-{name}-{section["n"]}-{section["slug"]}.png')
            count += 1
    return count


def pair_cards(shots, mockup_dir):
    """Cut each card of a page out of the two pictures, by the boxes sections.json holds for the cards."""
    path = shots / 'sections.json'
    if not path.is_file():
        return 0
    count = 0
    for page in json.loads(path.read_text())['pages']:
        name, scale = page['name'], page['scale']
        site_path, mockup_path = shots / f'{name}.png', mockup_dir / f'{name}.jpg'
        if not page.get('cards') or not (site_path.is_file() and mockup_path.is_file()):
            continue
        site = Image.open(site_path).convert('RGB')
        mockup = Image.open(mockup_path).convert('RGB')
        for number, card in enumerate(page['cards'], start=1):
            tile = TILE.match(card['name'])
            if tile and tile.group(2) != '1':
                continue
            crops = []
            for label, picture, box in (('site', site, card['site']), ('mock-up', mockup, card['mockup'])):
                # A little around the card, for its shadow.
                left = max(0, int((box['x'] - MARGIN) * scale))
                top = max(0, int((box['y'] - MARGIN) * scale))
                right = min(picture.width, int((box['x'] + box['width'] + MARGIN) * scale))
                bottom = min(picture.height, int((box['y'] + box['height'] + MARGIN) * scale))
                crops.append((picture.crop((left, top, right, bottom)), label))
            side_by_side(crops).save(shots / f'compare-{name}-card-{number}-{card["name"]}.png')
            count += 1
    return count


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('--shots', type=pathlib.Path)
    parser.add_argument('--mockup', type=pathlib.Path, default=ROOT / 'docs/site-mockup/screenshots')
    args = parser.parse_args()
    shots = args.shots or latest_phase()

    names = sorted(path.stem for path in shots.glob('*.png') if not path.stem.startswith(('compare-', 'title-')))
    if not names:
        sys.exit(f'There are no pictures in {shots}: run npm run shots first.')

    paired = 0
    for name in names:
        mockup_path = args.mockup / f'{name}.jpg'
        if not mockup_path.is_file():
            print(f'{name:<24} stands alone: the mock-up has no picture of it')
            continue
        site = Image.open(shots / f'{name}.png').convert('RGB')
        mockup = Image.open(mockup_path).convert('RGB')
        side_by_side([(site, 'site'), (mockup, 'mock-up')]).save(shots / f'compare-{name}.png')
        note = ''
        if site.size != mockup.size:
            note = f' (the site is {site.width} x {site.height}, the mock-up {mockup.width} x {mockup.height})'

        if name not in MOMENTS:
            kind = 'phone' if name.endswith('-phone') else 'wide'
            scale = 2 if kind == 'phone' else 1
            arrange = side_by_side if kind == 'phone' else stacked
            top = HEADER_HEIGHT[kind] * scale
            foot = FOOTER_HEIGHT[kind] * scale
            arrange([(site.crop((0, 0, site.width, top)), 'site'),
                     (mockup.crop((0, 0, mockup.width, top)), 'mock-up')]).save(shots / f'compare-{name}-header.png')
            arrange([(site.crop((0, max(0, site.height - foot), site.width, site.height)), 'site'),
                     (mockup.crop((0, max(0, mockup.height - foot), mockup.width, mockup.height)), 'mock-up')]
                    ).save(shots / f'compare-{name}-footer.png')
        print(f'{name:<24} paired{note}')
        paired += 1

    sections = pair_sections(shots, args.mockup)
    cards = pair_cards(shots, args.mockup)

    titles_path = shots / 'gold-titles.json'
    titles = json.loads(titles_path.read_text()) if titles_path.is_file() else []
    for title in titles:
        name = title['name']
        picture = shots / f'title-{name}.png'
        if not picture.is_file():
            continue
        lowest = min(title['stops'], key=lambda stop: stop['onLightest'])
        pictures = [(Image.open(picture).convert('RGB'),
                     f'site, lowest {lowest["color"]}: {lowest["onLightest"]:.2f}:1')]
        mockup_path = args.mockup / f'{name}.jpg'
        # A heading below the first screen is not where the mock-up's picture has its own.
        if title.get('h1', True) and mockup_path.is_file():
            clip, scale = title['clip'], title['scale']
            box = tuple(int(value * scale) for value in
                        (clip['x'], clip['y'], clip['x'] + clip['width'], clip['y'] + clip['height']))
            pictures.append((Image.open(mockup_path).convert('RGB').crop(box), 'mock-up'))
        arrange = stacked if sum(picture.width for picture, _ in pictures) > 2600 else side_by_side
        arrange(pictures).save(shots / f'compare-title-{name}.png')

    print(f'{paired} of {len(names)} pictures paired, {sections} sections, {cards} cards and {len(titles)} titles compared, in {shots}')
    return 0


if __name__ == '__main__':
    sys.exit(main())
