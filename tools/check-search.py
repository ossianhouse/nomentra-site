"""Check the static search and attribution links. Run with Python 3, no network."""
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import parse_qs, urljoin, urlsplit
from urllib.robotparser import RobotFileParser
import argparse
import shutil
import subprocess
import sys
import json
import xml.etree.ElementTree as ET

ROOT = Path(__file__).resolve().parents[1]
BASE = 'https://nomentra.app/'
STORE = 'https://apps.apple.com/app/apple-store/id6806285118?pt=129376137&ct=website&mt=8'
SCHENGEN = 'f27db09a-10cf-42a1-a48a-122de4db2a86'
UK = '730c2898-b231-433c-b997-b32a4fab4d97'
MAP = 'ee1cc767-163d-445e-bf97-0a709afdec21'
# All campaigns are pooled. The product page controls the screenshots.
PRODUCTS = {
    'us-substantial-presence-test-calculator': None,
    'us-travel-history': None,
    'states': None,
    'schengen': SCHENGEN,
    'cyprus-schengen': SCHENGEN,
    'schengen-calculator': SCHENGEN,
    'schengen-return-date': SCHENGEN,
    'schengen-for-british-passport-holders': SCHENGEN,
    'uk-ilr-citizenship-calculator': UK,
    'uk-ilr-absence-days': UK,
    'british-citizenship-absences': UK,
    'uk-183-day-calculator': None,  # Tax days use the standard listing.
    'how-many-countries-have-i-visited': MAP,
    'countries-visited-map': MAP,
    'cyprus-60-day-calculator': None,
    'travel-history-from-iphone-photos': None,
    'rules': None,
}
QR_FILES = {
    'us-substantial-presence-test-calculator': 'app-store-qr.png',
    'us-travel-history': 'app-store-qr.png',
    'states': 'app-store-qr.png',
    'schengen': 'web_schengen.png',
    'cyprus-schengen': 'web_schengen.png',
    'schengen-calculator': 'web_schengen.png',
    'schengen-return-date': 'web_return.png',
    'uk-ilr-citizenship-calculator': 'web_uk_absence.png',
    'uk-183-day-calculator': 'web_uk183.png',
    'cyprus-60-day-calculator': 'web_cyprus60.png',
    'how-many-countries-have-i-visited': 'web_countries.png',
    'rules': 'app-store-qr.png',
}


def store_link(product):
    return STORE + ('&ppid=' + product if product else '')


class Page(HTMLParser):
    def __init__(self, path):
        super().__init__()
        self.links, self.images, self.ids = [], [], set()
        self.meta, self.canonical, self.title = {}, [], ''
        self.headings = 0
        self.install_urls, self.sections = [], []
        self.structured = []
        self.in_title = self.in_json = False
        self.feed(path.read_text(encoding='utf-8'))
        self.close()

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if 'id' in a:
            assert a['id'] not in self.ids, a['id']
            self.ids.add(a['id'])
        if tag == 'section':
            self.sections.append(a.get('aria-labelledby'))
        if tag == 'meta':
            if a.get('name') == 'apple-itunes-app':
                assert 'apple-itunes-app' not in self.meta, 'Duplicate Smart App Banner'
            self.meta[a.get('name', a.get('property'))] = a.get('content')
        elif tag == 'title':
            self.in_title = True
        elif tag == 'h1':
            self.headings += 1
        elif tag == 'link' and a.get('rel') == 'canonical':
            self.canonical.append(a['href'])
        elif tag == 'script' and a.get('type') == 'application/ld+json':
            self.in_json = True
        elif tag == 'a' and 'href' in a:
            self.links.append((a['href'], self.sections[-1] if self.sections else None))
        elif tag == 'img':
            self.images.append(a['src'])

    def handle_data(self, data):
        if self.in_title:
            self.title += data
        if self.in_json:
            schema = json.loads(data)
            for item in schema.get('@graph', [schema]):
                self.structured.append(item)
                if 'installUrl' in item:
                    self.install_urls.append(item['installUrl'])

    def handle_endtag(self, tag):
        if tag == 'section':
            self.sections.pop()
        if tag == 'title':
            self.in_title = False
        if tag == 'script':
            self.in_json = False


parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('--write-qr', action='store_true', help='Rebuild and decode the seven QR files on macOS')
args = parser.parse_args()
pages = {BASE: Page(ROOT / 'index.html')}
for path in ROOT.glob('*/index.html'):
    pages[BASE + path.parent.name + '/'] = Page(path)
urls = [item.text for item in ET.parse(ROOT / 'sitemap.xml').findall('.//{*}loc')]
assert sorted(urls) == sorted(pages), 'Sitemap differs from public pages'
for parent, child in [('calculators', 'schengen'), ('schengen', 'cyprus-schengen'),
                      ('cyprus-schengen', 'schengen')]:
    url = BASE + parent + '/'
    assert any(urlsplit(urljoin(url, link)).path == '/' + child + '/'
               for link, _ in pages[url].links), ('Missing guide link', parent, child)
for slug in ('schengen', 'cyprus-schengen'):
    page = pages[BASE + slug + '/']
    assert page.title == page.meta['og:title'] == page.meta['twitter:title'], slug
    assert page.meta['description'] == page.meta['og:description'] == page.meta['twitter:description'], slug
    assert any(urljoin(BASE + slug + '/', link) == BASE + 'schengen-calculator/'
               for link, _ in page.links), ('Missing date check', slug)
guide = pages[BASE + 'schengen/']
for anchor in ('new-year', 'spain-france', 'outside-schengen', 'return-after-90', 'overstay'):
    assert anchor in guide.ids, ('Missing traveller question', anchor)
assert any(urljoin(BASE + 'schengen/', href) == BASE + 'schengen-return-date/'
           for href, _ in guide.links), 'Missing Schengen return planner'
robots = RobotFileParser()
robots.parse((ROOT / 'robots.txt').read_text(encoding='utf-8').splitlines())
assert BASE + 'sitemap.xml' in (robots.site_maps() or []), 'Missing sitemap in robots.txt'
for bot in ('googlebot', 'bingbot'):
    for url, page in pages.items():
        assert robots.can_fetch(bot, url), (bot, 'Blocked page', url)
        for field in ('robots', bot):
            directives = page.meta.get(field, '').lower().replace(',', ' ').split()
            assert not {'noindex', 'none', 'nofollow'}.intersection(directives), (bot, url, directives)
    assert robots.can_fetch(bot, BASE + 'sitemap.xml'), (bot, 'Blocked sitemap')

for slug, kind in [('how-many-countries-have-i-visited', 'WebApplication'), ('countries-visited-map', 'WebPage'),
                   ('states', 'WebApplication')]:
    url = BASE + slug + '/'
    page = pages[url]
    parent = BASE + 'calculators/' if slug == 'states' else BASE
    assert any(urljoin(parent, href) == url for href, _ in pages[parent].links), ('Missing map link', url)
    entries = [item for item in page.structured if item.get('@type') == kind]
    assert len(entries) == 1 and entries[0]['url'] == url, ('Map structured URL', url)
    assert entries[0]['description'] == page.meta['description'] == page.meta['og:description'] == page.meta['twitter:description'], url
    assert entries[0]['image'] == page.meta['og:image'], ('Map image', url)
    assert all(robots.can_fetch(bot, entries[0]['image']) for bot in ('googlebot', 'bingbot')), url
for slug in ('us-substantial-presence-test-calculator', 'us-travel-history'):
    url = BASE + slug + '/'
    page = pages[url]
    for parent in ('calculators/', 'travel-history-from-iphone-photos/'):
        assert any(urljoin(BASE + parent, href) == url for href, _ in pages[BASE + parent].links), (parent, url)
    apps = [item for item in page.structured if item.get('@type') == 'WebApplication']
    assert len(apps) == 1 and apps[0]['url'] == url, url
    assert apps[0]['description'] == page.meta['description'] == page.meta['og:description'] == page.meta['twitter:description'], url
    assert apps[0]['image'] == page.meta['og:image'], url
    assert all(robots.can_fetch(bot, apps[0]['image']) for bot in ('googlebot', 'bingbot')), url
assert len({p.title for p in pages.values()}) == len(pages), 'Duplicate title'
assert len({p.meta['description'] for p in pages.values()}) == len(pages), 'Duplicate description'
assert all(BASE + slug + '/' in pages for slug in PRODUCTS)
assert pages[BASE].install_urls == [STORE], 'Homepage installUrl must carry the website label'
qr_targets = {}
links = banners = 0
seen, queue = set(), [BASE]
while queue:
    url = queue.pop()
    if url in seen:
        continue
    seen.add(url)
    page = pages[url]
    assert page.headings == 1 and page.title and page.meta['description'], url
    assert page.canonical == [url] and page.meta['og:url'] == url, url
    slug = url[len(BASE):].strip('/')
    product = PRODUCTS.get(slug)
    target_link = store_link(product)
    store_links = []
    for href, section in page.links:
        dest = urlsplit(urljoin(url, href))
        if dest.hostname == 'apps.apple.com':
            expected = product
            if slug == 'rules':
                expected = {'gb': UK, 'schengen': SCHENGEN}.get(section)
            assert href == store_link(expected), (url, section, href, expected)
            store_links.append(href)
            links += 1
        if dest.hostname == 'nomentra.app':
            target = BASE + dest.path.lstrip('/')
            assert target in pages, (url, target)
            assert not dest.fragment or dest.fragment in pages[target].ids, (url, href)
            queue.append(target)
    if slug in PRODUCTS or url == BASE:
        assert target_link in store_links, ('Missing App Store link', url)
    if slug == 'rules':
        for specific in (UK, SCHENGEN):
            assert store_links.count(store_link(specific)) == 1, ('Rules product link', specific)
    for install in page.install_urls:
        assert install == target_link, (url, install)
    banner = page.meta.get('apple-itunes-app')
    if slug in PRODUCTS or banner is not None:
        assert banner, ('Missing Smart App Banner', url)
        app, data = banner.split(', affiliate-data=')
        assert app == 'app-id=6806285118' and parse_qs(data, keep_blank_values=True) == parse_qs(urlsplit(STORE).query), url
        banners += 1
    if slug in QR_FILES:
        path = ROOT / 'assets' / QR_FILES[slug]
        # The map invitation and the download panel use the same map QR.
        expected_uses = 2 if slug in ('how-many-countries-have-i-visited', 'states') else 1
        assert page.images.count('../assets/' + path.name) == expected_uses, ('QR image', url)
        assert path.is_file() or args.write_qr, path
        # Several guides use the same file. Decode it once and check every destination.
        previous = qr_targets.setdefault(str(path), target_link)
        assert previous == target_link, ('Conflicting QR destinations', slug)

assert seen == set(pages), 'Unreachable pages: ' + str(set(pages) - seen)
assert len(qr_targets) == len(set(QR_FILES.values()))
print(f'Passed: {len(pages)} linked pages, sitemap, Googlebot and Bingbot access, map metadata, '
      f'{links} App Store links and {banners} banners under ct=website.', flush=True)
if sys.platform == 'darwin' and shutil.which('swift'):
    mode = ['--write-qr'] if args.write_qr else []
    qr_args = [part for pair in qr_targets.items() for part in pair]
    subprocess.run(['swift', str(ROOT / 'tools/check-store-qr.swift'), *mode, *qr_args], check=True)
elif args.write_qr:
    parser.error('Rebuilding QR codes requires macOS with Swift')
else:
    print('QR file references passed. Decoding skipped because macOS with Swift is unavailable.')
