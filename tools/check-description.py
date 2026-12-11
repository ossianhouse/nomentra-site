#!/usr/bin/env python3
"""One description of Nomentra everywhere (owner's rule, 11 December 2026).

The App Store text is the source. Every public text that describes Nomentra
copies it word for word. Run before every push of this site:

    python3 tools/check-description.py

When the App Store text changes, change the values below first (and the
reference file Nomentra-clean/docs/marketing/describing-nomentra.md), then
the site, then run this check.
"""
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent

# Copied from the live App Store page (version 1.0.3), 11 December 2026.
NAME = 'Nomentra: Days Abroad Tracker'
LINE = ('Visa, tax and citizenship rules all depend on your days abroad. '
        'Nomentra counts them for you, from the photos on your iPhone.')
# The site's own headline, used on the sharing image.
HEADLINE = 'How many days were you abroad this year?'
SHARE_ALT = 'Nomentra. ' + HEADLINE
# Old wording that must not come back.
RETIRED = [
    'Your travel history, built from your photo locations',
    'builds your travel history from your photo locations',
    'For visas, tax and residency',
    'permitted iPhone location',
]
# Pages whose section about the app must open with the name and the line.
APP_SECTION_PAGES = ['rules/index.html', 'schengen-calculator/index.html',
                     'uk-ilr-citizenship-calculator/index.html', 'tools/rules-page/rules-template.html']

problems = []


def read(rel):
    return (ROOT / rel).read_text(encoding='utf-8')


def meta(text, attr, key):
    m = re.search(r'<meta %s="%s" content="([^"]*)"' % (attr, re.escape(key)), text)
    return m.group(1) if m else None


home = read('index.html')
for attr, key in [('name', 'description'), ('property', 'og:description')]:
    if meta(home, attr, key) != LINE:
        problems.append(f'index.html: {key} is not the App Store line')
if NAME not in (re.search(r'<title>([^<]*)</title>', home) or [None, ''])[1]:
    problems.append('index.html: <title> does not start from the App Store name')
if LINE not in home.split('</head>', 1)[1]:
    problems.append('index.html: the line is not on the page under the headline')
ld = re.search(r'<script type="application/ld\+json">(.*?)</script>', home, re.S)
app = next((n for n in json.loads(ld.group(1))['@graph'] if n.get('@type') == 'MobileApplication'), {}) if ld else {}
if app.get('description') != LINE or app.get('alternateName') != NAME:
    problems.append('index.html: structured data does not carry the App Store name and line')

for rel in APP_SECTION_PAGES:
    if f'<h2 id="app">{NAME}</h2>\n      <p>{LINE}</p>' not in read(rel):
        problems.append(f'{rel}: the app section does not open with the name and the line')

if f'<h1>{HEADLINE}</h1>' not in read('tools/og.html'):
    problems.append('tools/og.html: the sharing image does not show the headline (redraw assets/og.png after fixing)')

for path in sorted(ROOT.rglob('*.html')):
    rel = path.relative_to(ROOT).as_posix()
    if rel.startswith('.git/') or path.name.startswith('_'):
        continue
    text = path.read_text(encoding='utf-8')
    alt = meta(text, 'property', 'og:image:alt')
    if alt is not None and alt != SHARE_ALT:
        problems.append(f'{rel}: og:image:alt is not "{SHARE_ALT}"')
    for old in RETIRED:
        if old in text:
            problems.append(f'{rel}: retired wording "{old}"')

if problems:
    print('Description check: FAILED')
    for p in problems:
        print(' -', p)
    sys.exit(1)
print('Description check: passed (App Store name and line on the home page, structured data, '
      f'{len(APP_SECTION_PAGES)} app sections and every sharing tag; no retired wording)')
