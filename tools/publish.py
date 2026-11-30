"""Apply one change sent from the upload page (upload.rjrolin.com) to the site.

Usage: python3 tools/publish.py <job.json>      (run from the repo root, inside GitHub Actions)

The job comes from the Cloudflare Worker through a repository_dispatch event:
  {"kind": "project", "change_id", "section": "homes"|"other", "name", "text",
   "details": {"beds","baths","sqft","town","finished","progress"}, "photos": [upload ids]}
  {"kind": "add",     "change_id", "target": "<project id>", "photos": [upload ids]}
  {"kind": "contact", "change_id", "contact": {"phone","email","service_area"}}
  {"kind": "undo",    "change_id", "undo": <the undo record this script wrote for an earlier change>}

Photos are fetched from the Worker (authenticated with this workflow's GitHub OIDC token),
made into the site's three sizes, and saved without EXIF (so no GPS location).
Nothing is invented: the description is Robert's own words with spacing, capitals and
end punctuation tidied, and facts come only from the fields he filled in.
Writes data/site.json, tools/config.json, img/{t,m,f}/ and result.json (summary + undo record).
"""
import io, json, os, re, sys, urllib.request
from datetime import datetime
from zoneinfo import ZoneInfo

from PIL import Image, ImageOps
try:
    import pillow_heif
    pillow_heif.register_heif_opener()
except ImportError:
    pass

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import render

P = render.P
SIZES = {'t': (560, 66), 'm': (1200, 72), 'f': (1600, 80)}
MONTHS = 'January February March April May June July August September October November December'.split()
CONTACT_FIELDS = ('phone', 'email', 'service_area')


def tidy(text):
    """Same rules as tidy() in worker/src/page.js, so the preview matches."""
    lines = [l.strip() for l in (text or '').replace('\r', '').split('\n') if l.strip()]
    s = ' '.join(l if re.search(r'[.!?]$', l) else l + '.' for l in lines)
    s = re.sub(r'\s+', ' ', s)
    s = re.sub(r'\s+([,.!?])', r'\1', s)
    s = re.sub(r'\bi\b', 'I', s)
    s = re.sub(r'(^|[.!?]\s+)([a-z])', lambda m: m.group(1) + m.group(2).upper(), s)
    return s.strip()


def clean(v, n=120):
    return re.sub(r'\s+', ' ', str(v or '')).strip()[:n]


def facts_from(d):
    """Same rules as facts() in worker/src/page.js."""
    facts, year = [], None
    if d.get('progress'):
        facts.append(['Status', 'In progress'])
    elif clean(d.get('finished')):
        f = clean(d['finished'], 40)
        facts.append(['Completed', f])
        y = re.findall(r'(?:19|20)\d\d', f)
        year = int(y[-1]) if y else None
    sq = re.sub(r'[^\d]', '', str(d.get('sqft') or ''))
    if sq:
        facts.append(['Size', f'{int(sq):,} sq ft'])
    lay = ([f"{clean(d['beds'], 4)} bed"] if clean(d.get('beds')) else []) + \
          ([f"{clean(d['baths'], 4)} bath"] if clean(d.get('baths')) else [])
    if lay:
        facts.append(['Layout', ' · '.join(lay)])
    if clean(d.get('town')):
        t = clean(d['town'], 60)
        facts.append(['Location', t if re.search(r',\s*[A-Za-z]{2}$', t) else f'{t}, TX'])
    return facts, year


def slug(s):
    return re.sub(r'[^a-z0-9]+', '-', s.lower()).strip('-')[:40] or 'project'


def oidc_token():
    url = os.environ['ACTIONS_ID_TOKEN_REQUEST_URL'] + '&audience=rj-rolin-upload'
    req = urllib.request.Request(url, headers={'Authorization': 'Bearer ' + os.environ['ACTIONS_ID_TOKEN_REQUEST_TOKEN']})
    return json.load(urllib.request.urlopen(req, timeout=30))['value']


def fetch_photo(pid):
    if not re.fullmatch(r'[0-9a-f-]{36}', pid):
        raise ValueError('bad photo id')
    req = urllib.request.Request(os.environ['WORKER_URL'].rstrip('/') + '/api/gh/photo/' + pid,
                                 headers={'Authorization': 'Bearer ' + oidc_token(), 'User-Agent': 'rj-site-bot'})
    return urllib.request.urlopen(req, timeout=60).read()


def save_images(blobs, stem, start=1):
    out = []
    for i, data in enumerate(blobs, start):
        im = Image.open(io.BytesIO(data))
        im = ImageOps.exif_transpose(im).convert('RGB')  # upright; re-encoding drops EXIF (incl. GPS)
        name = f'{stem}_{i:02d}.jpg'
        for k, (px, q) in SIZES.items():
            c = im.copy()
            if max(c.size) > px:
                c.thumbnail((px, px), Image.LANCZOS)
            os.makedirs(P('img', k), exist_ok=True)
            c.save(P('img', k, name), 'JPEG', quality=q, optimize=True, progressive=True)
            if k == 'f':
                out.append([name, c.size[0], c.size[1]])
    return out


def delete_images(names):
    for n in names:
        for k in SIZES:
            try:
                os.remove(P('img', k, n))
            except FileNotFoundError:
                pass


def main(job_path, photo_loader=fetch_photo):
    job = json.load(open(job_path, encoding='utf-8'))
    site = json.load(open(P('data', 'site.json'), encoding='utf-8'))
    cfg = json.load(open(P('tools', 'config.json'), encoding='utf-8'))
    url = cfg['site_url'].rstrip('/') + '/'
    now = datetime.now(ZoneInfo('America/Chicago'))
    cid = re.sub(r'[^0-9a-z]', '', str(job.get('change_id', '')).lower())[:12] or now.strftime('%H%M%S')
    kind = job['kind']
    every = site['homes'] + site['other']
    result = {}

    if kind == 'project':
        name = clean(job.get('name'), 80)
        photos_ids = job.get('photos') or []
        if not name or not photos_ids:
            raise SystemExit('a new project needs a name and at least one photo')
        name = name[:1].upper() + name[1:]
        facts, year = facts_from(job.get('details') or {})
        pid = job['pid'] if re.fullmatch(r'u[0-9a-z]{10}', str(job.get('pid', ''))) else 'u' + cid[:10].ljust(10, '0')
        photos = save_images([photo_loader(x) for x in photos_ids], f'{pid}_{slug(name)}')
        proj = dict(id=pid, name=name, facts=facts, features='', desc=tidy(job.get('text'))[:1500],
                    posted=f'{MONTHS[now.month - 1]} {now.day}, {now.year}', sort=year or now.year,
                    progress=bool((job.get('details') or {}).get('progress')), thumb=photos[0][0], photos=photos)
        section = 'other' if job.get('section') == 'other' else 'homes'
        render.place(site, section, proj)
        result = dict(summary=f'New project "{name}" ({len(photos)} photos)', link=f'{url}#{pid}', wait_text=f'"{pid}"',
                      undo=dict(type='remove_project', id=pid, photos=[p[0] for p in photos]))

    elif kind == 'add':
        b = next((x for x in every if x['id'] == job.get('target')), None)
        if b is None or not job.get('photos'):
            raise SystemExit('unknown project or no photos')
        start = len(b['photos']) + 1
        stem = f"{b['id']}_{slug(b['name'])}_{cid[:6]}"
        photos = save_images([photo_loader(x) for x in job['photos']], stem, start)
        b['photos'] += photos
        result = dict(summary=f'{len(photos)} more photos for "{b["name"]}"', link=f'{url}#{b["id"]}',
                      wait_text=photos[0][0], undo=dict(type='remove_photos', id=b['id'], photos=[p[0] for p in photos]))

    elif kind == 'contact':
        new = {k: clean((job.get('contact') or {}).get(k), 120) for k in CONTACT_FIELDS}
        old = {k: cfg.get(k, '') for k in CONTACT_FIELDS}
        cfg.update(new)
        shown = ', '.join(f'{k.replace("_", " ")}: {v or "(hidden)"}' for k, v in new.items())
        result = dict(summary=f'Contact details changed ({shown})', link=f'{url}#contact',
                      wait_text=None, undo=dict(type='restore_contact', old=old))

    elif kind == 'undo':
        u = job['undo']
        if u['type'] == 'remove_project':
            for lst in (site['homes'], site['other']):
                lst[:] = [x for x in lst if x['id'] != u['id']]
            delete_images(u['photos'])
            result = dict(summary='Undid a new project')
        elif u['type'] == 'remove_photos':
            for x in every:
                if x['id'] == u['id']:
                    x['photos'] = [p for p in x['photos'] if p[0] not in u['photos']]
                    if x['thumb'] in u['photos'] and x['photos']:
                        x['thumb'] = x['photos'][0][0]
            delete_images(u['photos'])
            result = dict(summary='Undid added photos')
        elif u['type'] == 'restore_contact':
            cfg.update({k: u['old'].get(k, '') for k in CONTACT_FIELDS})
            result = dict(summary='Undid a contact change')
        result.update(link=url, wait_text=None, undo=None)
    else:
        raise SystemExit('unknown kind ' + kind)

    json.dump(site, open(P('data', 'site.json'), 'w', encoding='utf-8'), indent=1, ensure_ascii=False)
    json.dump(cfg, open(P('tools', 'config.json'), 'w', encoding='utf-8'), indent=1, ensure_ascii=False)
    render.render()
    result['change_id'] = cid
    json.dump(result, open('result.json', 'w'), indent=1)
    print(result['summary'])


if __name__ == '__main__':
    main(sys.argv[1])
