"""Build the public R J Rolin Contractors website (static, no server code).

Usage: python3 build_site.py <complete_builds_dir> <original_portfolio_dir> <out_dir>
  complete_builds_dir: unzipped site_part*.zip  (portfolio/index.html + portfolio/images)
  original_portfolio_dir: unzipped _deliver.zip (portfolio/index.html + portfolio/images)
Builds.json for the homes is read from ../complete-builds/builds.json next to this script.
Edit CONFIG below for contact details and the site address, then rebuild.
"""
import json, os, re, sys, shutil, html
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
CONFIG = json.load(open(os.path.join(HERE, 'config.json')))

CB, ORIG, OUT = sys.argv[1:4]
BUILDS = json.load(open(os.path.join(HERE, '..', 'complete-builds', 'builds.json')))

# Original-portfolio builds already shown as complete homes (same house) -> left out of "Other work".
IN_HOMES = {"Green ranch with two-car garage", "Tan metal-roof home", "Gray three-bedroom ranch",
            "Fire-damage rebuild", "Two-story garage apartment", "Long tan ranch with carport",
            "Three-bedroom spec home"}

SIZES = {'t': (560, 66), 'm': (1200, 72), 'f': (1600, 80)}  # thumb / medium / full


def blank(v):
    return v is None or str(v).strip() in ('', '—', '-')


def page_data(path):
    t = open(path, encoding='utf-8').read()
    return json.loads(re.search(r'const B=(\[.*?\]);\n', t, re.S).group(1))


shutil.rmtree(OUT, ignore_errors=True)
for k in SIZES:
    os.makedirs(os.path.join(OUT, 'img', k))


def make(src, name):
    im = Image.open(src).convert('RGB')
    dims = {}
    for k, (px, q) in SIZES.items():
        c = im.copy()
        if k == 'f' and max(c.size) <= px:  # already full size: keep the original file untouched
            shutil.copyfile(src, os.path.join(OUT, 'img', k, name)); dims[k] = c.size; continue
        if max(c.size) > px:
            c.thumbnail((px, px), Image.LANCZOS)
        c.save(os.path.join(OUT, 'img', k, name), 'JPEG', quality=q, optimize=True, progressive=True)
        dims[k] = c.size
    return dims


def short_date(s):
    return s


# Public wording for a few descriptions (same facts as builds.json, phrased for visitors).
PUBLIC_DESC = {
    'H01': 'Built as a spec home, with a back porch, ceramic floors in the foyer and an open-concept layout.',
    'H10': 'A 1,008 sq ft country cabin on a pier-and-beam foundation, posted in March 2024.',
}
def public(bid, d):
    d = PUBLIC_DESC.get(bid, d)
    return re.sub(r'\s*Robert confirmed it was a complete new home\.', '', d).strip()


homes = []
for b in BUILDS['builds']:
    facts = []
    if not blank(b['year']):
        facts.append(['Completed' if b['year'].isdigit() else 'Status', b['year']])
    if not blank(b['sqft']):
        facts.append(['Size', f"{int(b['sqft']):,} sq ft" if b['sqft'].isdigit() else b['sqft']])
    bed = [] if blank(b['beds']) else [f"{b['beds']} bed"]
    bath = [] if blank(b['baths']) else [f"{b['baths']} bath"]
    if bed or bath:
        facts.append(['Layout', ' · '.join(bed + bath)])
    if not blank(b['stories']):
        facts.append(['Stories', b['stories']])
    if not blank(b['loc']):
        facts.append(['Location', b['loc']])
    photos = []
    for p in b['photos']:
        d = make(os.path.join(CB, 'portfolio', 'images', p['file']), p['file'])
        photos.append([p['file'], d['f'][0], d['f'][1]])
    year = b['year'] if b['year'].isdigit() else re.findall(r'(?:19|20)\d\d', b['posted'])[-1]
    homes.append(dict(id=b['id'].lower(), name=b['name'], facts=facts, features='' if blank(b['features']) else b['features'],
                      desc=public(b['id'], b['desc']), posted=b['posted'], sort=int(year), progress=b['year'] == 'In progress',
                      thumb=b['key'][0], photos=photos))
homes.sort(key=lambda h: (h['sort'], h['id']), reverse=True)

other = []
for i, b in enumerate(page_data(os.path.join(ORIG, 'portfolio', 'index.html'))):
    if b['name'] in IN_HOMES:
        continue
    photos = []
    for p in b['photos']:
        d = make(os.path.join(ORIG, 'portfolio', 'images', p), p)
        photos.append([p, d['f'][0], d['f'][1]])
    other.append(dict(id='w%02d' % (i + 1), name=b['name'], facts=[], features='', desc=b['desc'],
                      posted=b['date'] + (f" ({b['extra']})" if b.get('extra') else ''),
                      sort=int(b['date'][-4:]), progress=False, thumb=b['thumb'], photos=photos))
other.sort(key=lambda h: h['sort'], reverse=True)

cover = BUILDS['cover']
url = CONFIG['site_url'].rstrip('/') + '/'
esc = lambda s: html.escape(str(s), quote=True)
c = CONFIG
contact_rows = []
if c.get('phone'):
    tel = re.sub(r'[^0-9+]', '', c['phone'])
    contact_rows.append(f'<a class="crow" href="tel:{esc(tel)}"><span>Call or text</span>{esc(c["phone"])}</a>')
if c.get('email'):
    contact_rows.append(f'<a class="crow" href="mailto:{esc(c["email"])}"><span>Email</span>{esc(c["email"])}</a>')
if c.get('service_area'):
    contact_rows.append(f'<div class="crow"><span>Service area</span>{esc(c["service_area"])}</div>')
contact_rows.append(f'<div class="crow"><span>Based in</span>Onalaska, Texas</div>')

n_homes = len(homes)
n_photos = sum(len(h['photos']) for h in homes + other)
first_year = min(h['sort'] for h in homes)
desc_meta = (f"R J Rolin Contractors, Onalaska, Texas. Jacob and Robert Rolin build complete homes. "
             f"See {n_homes} homes and other work, with photos from {first_year} to today.")
about = c.get('about') or (
    f"R J Rolin Contractors is run by Jacob Rolin and Robert Rolin out of Onalaska, Texas. "
    f"This site shows {n_homes} complete homes they have built, from a {first_year} spec home in Livingston "
    f"to the home they are building now, plus additions, bathrooms, decks, carports and other jobs from over the years. "
    f"Every photo comes from their own job posts.")

data = json.dumps(dict(homes=homes, other=other), separators=(',', ':'), ensure_ascii=False)
cover_size = Image.open(os.path.join(OUT, 'img', 'f', cover)).size

page = open(os.path.join(HERE, 'template.html'), encoding='utf-8').read()
for k, v in {
    '__URL__': esc(url), '__DESC__': esc(desc_meta), '__COVER__': cover,
    '__CW__': str(cover_size[0]), '__CH__': str(cover_size[1]),
    '__FB__': esc(c['facebook']), '__ABOUT__': esc(about),
    '__CONTACT__': '\n'.join(contact_rows), '__NHOMES__': str(n_homes), '__NPHOTOS__': str(n_photos),
    '__FIRST__': str(first_year), '__DATA__': data.replace('</', '<\\/'),
}.items():
    page = page.replace(k, v)
open(os.path.join(OUT, 'index.html'), 'w', encoding='utf-8').write(page)
open(os.path.join(OUT, '.nojekyll'), 'w').close()
open(os.path.join(OUT, 'robots.txt'), 'w').write(f"User-agent: *\nAllow: /\nSitemap: {url}sitemap.xml\n")
open(os.path.join(OUT, 'sitemap.xml'), 'w').write(
    f'<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>{esc(url)}</loc></url></urlset>\n')
if c.get('custom_domain'):
    open(os.path.join(OUT, 'CNAME'), 'w').write(c['custom_domain'].strip() + '\n')
print(n_homes, 'homes;', len(other), 'other jobs;', n_photos, 'photos')
