"""Render the public site from data/site.json + tools/config.json + tools/template.html.

Usage: python3 tools/render.py            (run from the repo root)

Writes index.html, robots.txt, sitemap.xml, CNAME, and one preview-<token>.html page
for each draft waiting for Robert's YES. Stale preview pages are removed.
This replaces build_site.py for day-to-day updates (build_site.py rebuilt everything from
the original Facebook photo zips; its output was frozen into data/site.json).
"""
import copy, glob, html, json, os, re
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
P = lambda *a: os.path.join(ROOT, *a)
esc = lambda s: html.escape(str(s), quote=True)


def load():
    return (json.load(open(P('data', 'site.json'), encoding='utf-8')),
            json.load(open(P('tools', 'config.json'), encoding='utf-8')))


def page(site, c, banner=''):
    homes, other, cover = site['homes'], site['other'], site['cover']
    url = c['site_url'].rstrip('/') + '/'
    rows = []
    if c.get('phone'):
        tel = re.sub(r'[^0-9+]', '', c['phone'])
        rows.append(f'<a class="crow" href="tel:{esc(tel)}"><span>Call or text</span>{esc(c["phone"])}</a>')
    if c.get('email'):
        rows.append(f'<a class="crow" href="mailto:{esc(c["email"])}"><span>Email</span>{esc(c["email"])}</a>')
    if c.get('service_area'):
        rows.append(f'<div class="crow"><span>Service area</span>{esc(c["service_area"])}</div>')
    rows.append('<div class="crow"><span>Based in</span>Onalaska, Texas</div>')
    n_homes = len(homes)
    n_photos = sum(len(h['photos']) for h in homes + other)
    first = min(h['sort'] for h in homes)
    desc = (f"R J Rolin Contractors, Onalaska, Texas. Jacob and Robert Rolin build complete homes. "
            f"See {n_homes} homes and other work, with photos from {first} to today.")
    about = c.get('about') or (
        f"R J Rolin Contractors is run by Jacob Rolin and Robert Rolin out of Onalaska, Texas. "
        f"This site shows {n_homes} complete homes they have built, from a {first} spec home in Livingston "
        f"to the home they are building now, plus additions, bathrooms, decks, carports and other jobs from over the years. "
        f"Every photo comes from their own job posts.")
    data = json.dumps(dict(homes=homes, other=other), separators=(',', ':'), ensure_ascii=False)
    cw, ch = Image.open(P('img', 'f', cover)).size
    t = open(P('tools', 'template.html'), encoding='utf-8').read()
    for k, v in {
        '__URL__': esc(url), '__DESC__': esc(desc), '__COVER__': cover, '__CW__': str(cw), '__CH__': str(ch),
        '__FB__': esc(c['facebook']), '__ABOUT__': esc(about), '__CONTACT__': '\n'.join(rows),
        '__NHOMES__': str(n_homes), '__NPHOTOS__': str(n_photos), '__FIRST__': str(first),
        '__DATA__': data.replace('</', '<\\/'),
    }.items():
        t = t.replace(k, v)
    if banner:
        t = t.replace('<meta charset="utf-8">', '<meta charset="utf-8">\n<meta name="robots" content="noindex,nofollow">', 1)
        t = t.replace('<body>', '<body>\n' + banner, 1)
    return t


def with_draft(site, c, d):
    """Return (site, config) as they would look if draft d were published."""
    s, cfg = copy.deepcopy(site), copy.deepcopy(c)
    if d['kind'] == 'contact':
        cfg.update(d['contact'])
    elif d['kind'] == 'project':
        place(s, d['section'], d['project'])
    elif d['kind'] == 'add':
        for b in s['homes'] + s['other']:
            if b['id'] == d['target']:
                b['photos'] += d['photos']
    return s, cfg


def place(site, section, proj):
    lst = site[section]
    lst.insert(0, proj)
    lst.sort(key=lambda b: -b['sort'])  # stable: the new project leads its year


BANNER = ('<div style="background:#ffd84d;color:#1f2a33;padding:10px 16px;'
          'font:600 15px/1.4 system-ui,sans-serif;text-align:center">PREVIEW ONLY, not live yet. '
          'To publish it, reply YES to the email that sent you this link. Reply NO to throw it away.</div>')


def render():
    site, c = load()
    url = c['site_url'].rstrip('/') + '/'
    open(P('index.html'), 'w', encoding='utf-8').write(page(site, c))
    keep = set()
    for d in site.get('drafts', []):
        s, cfg = with_draft(site, c, d)
        name = f"preview-{d['token']}.html"
        keep.add(name)
        open(P(name), 'w', encoding='utf-8').write(page(s, cfg, BANNER))
    for f in glob.glob(P('preview-*.html')):
        if os.path.basename(f) not in keep:
            os.remove(f)
    open(P('.nojekyll'), 'w').close()
    open(P('robots.txt'), 'w').write(f"User-agent: *\nAllow: /\nDisallow: /preview-\nSitemap: {url}sitemap.xml\n")
    open(P('sitemap.xml'), 'w').write(
        f'<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>{esc(url)}</loc></url></urlset>\n')
    if c.get('custom_domain'):
        open(P('CNAME'), 'w').write(c['custom_domain'].strip() + '\n')


if __name__ == '__main__':
    render()
    print('rendered')
