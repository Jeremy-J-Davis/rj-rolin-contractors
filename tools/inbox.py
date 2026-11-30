"""Turn one email sent to projects@rjrolin.com into a site update.

Usage: python3 tools/inbox.py <raw-email-file>      (run from the repo root)
Env:   ALLOWED_SENDERS  comma-separated addresses that may update the site
       SITE_URL         defaults to tools/config.json site_url

What an email can do:
  * New project: photos attached, subject = project name, body = a few words about it.
    Subject starting with "Other:" puts it under "Other work"; otherwise "Complete homes".
    Same subject as a project already on the site -> the photos are added to that project.
  * Contact update: subject starting with "Contact", body lines like "Phone: 936-555-0100",
    "Email: ...", "Area: Polk and San Jacinto counties". "Phone: none" removes a field.
  * Reply to a preview email: YES publishes, NO throws it away, more photos are added.
Every change is held as a draft with a preview page until the sender replies YES.

Nothing is invented: facts are only taken when written in the email, and the description
is the sender's own words with spacing, capitals and punctuation tidied.
Writes data/site.json, images in img/{t,m,f}/, and outbox.json (emails to send).
"""
import email, html, io, json, os, re, secrets, sys
from datetime import datetime, timezone
from zoneinfo import ZoneInfo
from email import policy
from email.utils import parseaddr, parsedate_to_datetime, make_msgid

from PIL import Image, ImageOps
try:
    import pillow_heif
    pillow_heif.register_heif_opener()
except ImportError:
    pass

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import render

ROOT = render.ROOT
P = render.P
SIZES = {'t': (560, 66), 'm': (1200, 72), 'f': (1600, 80)}
MONTHS = 'January February March April May June July August September October November December'.split()
TOWNS = ['Onalaska', 'Livingston', 'Coldspring', 'Trinity', 'Huntsville', 'Point Blank', 'Crockett', 'Groveton',
         'Lufkin', 'Shepherd', 'Cleveland', 'Conroe', 'Willis', 'Goodrich', 'Corrigan', 'Woodville', 'Riverside',
         'New Waverly', 'Dallardsville', 'Moscow', 'Leggett', 'Camden', 'Oakhurst', 'Seven Oaks', 'Splendora',
         'Ace', 'Votaw', 'Romayor', 'Diboll', 'Apple Springs', 'Pennington', 'Lovelady', 'Midway']
TOKEN_RE = re.compile(r'\[RJ-([a-z0-9]{8})\]', re.I)


# ---------- reading the email ----------
def body_text(msg):
    part = msg.get_body(preferencelist=('plain', 'html'))
    if part is None:
        return ''
    t = part.get_content()
    if part.get_content_type() == 'text/html':
        t = re.sub(r'(?is)<(script|style).*?</\1>', ' ', t)
        t = re.sub(r'(?i)<br\s*/?>|</(p|div|li|tr|h\d)>', '\n', t)
        t = html.unescape(re.sub(r'<[^>]+>', ' ', t))
    out = []
    for line in t.replace('\r', '').split('\n'):
        s = line.strip()
        if re.match(r'^(On .{5,200}wrote:|-----+ ?Original Message|From: .+|Sent from (my )?\w+|Get Outlook for)', s, re.I) \
                or s == '--' or s == '-- ':
            break  # quoted reply or signature starts
        if s.startswith('>'):
            continue
        out.append(s)
    return '\n'.join(out).strip()


def photos_in(msg):
    out = []
    for part in msg.walk():
        if part.get_content_maintype() == 'multipart':
            continue
        ctype = part.get_content_type()
        name = (part.get_filename() or '').lower()
        if ctype.startswith('image/') or name.endswith(('.jpg', '.jpeg', '.png', '.heic', '.heif', '.webp')):
            data = part.get_payload(decode=True)
            if not data:
                continue
            try:
                im = Image.open(io.BytesIO(data))
                im.load()
            except Exception:
                continue
            if max(im.size) < 400:  # signature logos, emoji, tiny icons
                continue
            out.append(im)
    return out


# ---------- tidying words (never adding facts) ----------
def tidy(text):
    text = re.sub(r'[ \t]+', ' ', text)
    lines = [l.strip() for l in text.split('\n') if l.strip()]  # phone notes use one line per thought
    s = ' '.join(l if re.search(r'[.!?]$', l) else l + '.' for l in lines)
    for t in [w for w in TOWNS + MONTHS + [m[:3] for m in MONTHS] if w not in ('May', 'Ace', 'Midway')] + ['Texas', 'TX']:
        s = re.sub(r'\b' + t + r'\b', t, s, flags=re.I)
    s = re.sub(r'\s+([,.!?])', r'\1', s)
    s = re.sub(r'\bi\b', 'I', s)
    s = re.sub(r'(^|[.!?]\s+)([a-z])', lambda m: m.group(1) + m.group(2).upper(), s)
    s = re.sub(r'\.{2,}$', '.', s)
    return s.strip()


def clean_subject(s):
    s = (s or '').strip()
    while True:
        n = re.sub(r'^(re|fwd?|fw|new project|project)\s*[:\-]\s*', '', s, flags=re.I)
        if n == s:
            break
        s = n
    return TOKEN_RE.sub('', s).strip(' -:')


def sentence_case(s):
    s = re.sub(r'\s+', ' ', s).strip()
    return s[:1].upper() + s[1:] if s else s


def facts_from(text):
    facts, low = [], text.lower()
    done = re.search(r'\b(?:finished|completed|done|built)\b[^.\n]{0,25}?\b(?:(' + '|'.join(m[:3] for m in MONTHS) +
                     r')[a-z]*\.?\s+)?((?:19|20)\d\d)\b', text, re.I)
    progress = bool(re.search(r'\b(in progress|under construction|building now|still building|not finished)\b', low))
    year = None
    if progress:
        facts.append(['Status', 'In progress'])
    elif done:
        mon = next((m for m in MONTHS if done.group(1) and m.lower().startswith(done.group(1).lower()[:3])), None)
        year = int(done.group(2))
        facts.append(['Completed', f'{mon} {year}' if mon else str(year)])
    m = re.search(r'([\d,]{3,6})\s*(?:sq\.?\s*f(?:ee)?t\.?|sf\b|square\s*f(?:ee|oo)t)', low)
    if m:
        n = int(m.group(1).replace(',', ''))
        facts.append(['Size', f'{n:,} sq ft'])
    bed = re.search(r'\b(\d+)\s*(?:-\s*)?(?:bed(?:room)?s?|br|bd)\b', low)
    bath = re.search(r'\b(\d+(?:\.5)?|\d\s*1/2)\s*(?:-\s*)?(?:bath(?:room)?s?|ba)\b', low)
    lay = ([f'{bed.group(1)} bed'] if bed else []) + ([f'{bath.group(1).replace(" 1/2", ".5")} bath'] if bath else [])
    if lay:
        facts.append(['Layout', ' · '.join(lay)])
    st = re.search(r'\b(one|two|three|1|2|3)[\s-]*stor(?:y|ies)\b', low)
    if st:
        facts.append(['Stories', {'one': '1', 'two': '2', 'three': '3'}.get(st.group(1), st.group(1))])
    loc = re.search(r'(?im)^\s*location\s*[:\-]\s*(.+)$', text)
    if loc:
        facts.append(['Location', loc.group(1).strip().rstrip('.')])
    else:
        town = next((t for t in TOWNS if re.search(r'\b' + t + r'\b', text, re.I)), None)
        if town:
            facts.append(['Location', f'{town}, TX'])
    return facts, year, progress


# ---------- images ----------
def save_images(ims, stem, start=1):
    out = []
    for i, im in enumerate(ims, start):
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


def delete_images(photos):
    for p in photos:
        for k in SIZES:
            try:
                os.remove(P('img', k, p[0]))
            except FileNotFoundError:
                pass


def slug(s):
    return re.sub(r'[^a-z0-9]+', '-', s.lower()).strip('-')[:40] or 'project'


# ---------- main ----------
def main(path):
    raw = open(path, 'rb').read()
    msg = email.message_from_bytes(raw, policy=policy.default)
    sender = parseaddr(str(msg.get('From', '')))[1].lower()
    allowed = {a.strip().lower() for a in os.environ.get('ALLOWED_SENDERS', '').split(',') if a.strip()}
    if sender not in allowed:
        print('ignored: sender not allowed:', sender)
        return
    site = json.load(open(P('data', 'site.json'), encoding='utf-8'))
    cfg = json.load(open(P('tools', 'config.json'), encoding='utf-8'))
    site.setdefault('drafts', [])
    url = os.environ.get('SITE_URL') or cfg['site_url'].rstrip('/') + '/'
    msgid = str(msg.get('Message-ID', '')).strip()
    raw_subject = str(msg.get('Subject', ''))
    text = body_text(msg)
    ims = photos_in(msg)
    try:
        when = parsedate_to_datetime(str(msg['Date'])).astimezone(ZoneInfo('America/Chicago'))
    except Exception:
        when = datetime.now(ZoneInfo('America/Chicago'))
    outbox = []

    def reply(subject, body, wait=None):
        outbox.append(dict(to=sender, subject=subject, text=body + '\n\n(R J Rolin website robot)',
                           in_reply_to=msgid, wait_for=wait[0] if wait else None, wait_text=wait[1] if wait else None))

    def save():
        json.dump(site, open(P('data', 'site.json'), 'w', encoding='utf-8'), indent=1, ensure_ascii=False)
        render.render()

    tok = TOKEN_RE.search(raw_subject) or TOKEN_RE.search(text)
    if tok:  # ----- reply to a preview
        d = next((x for x in site['drafts'] if x['token'] == tok.group(1).lower()), None)
        if d is None:
            reply(f'Re: {clean_subject(raw_subject)}', 'That preview was already published or thrown away, so nothing changed.')
        else:
            first = (text.split() or [''])[0].strip('.!,').lower()
            label = d['label']
            if first in ('yes', 'y', 'ok', 'okay', 'publish', 'approved', 'approve', 'good', 'yep', 'yeah', 'looks'):
                site['drafts'].remove(d)
                s2, c2 = render.with_draft(site, cfg, d)
                site.update(homes=s2['homes'], other=s2['other'])
                json.dump(c2, open(P('tools', 'config.json'), 'w', encoding='utf-8'), indent=1, ensure_ascii=False)
                save()
                anchor = '#contact' if d['kind'] == 'contact' else '#' + (d.get('target') or d['project']['id'])
                reply(f'Live: {label} [RJ-{d["token"]}]',
                      f'Done. "{label}" is now on the website:\n{url}{anchor}\n\n'
                      'If you see a mistake, email Jeremy.', wait=(url, {'project': lambda: d['project']['id'], 'add': lambda: d['photos'][0][0]}.get(d['kind'], lambda: None)()))
            elif first in ('no', 'n', 'cancel', 'delete', 'discard', 'stop', 'nope'):
                site['drafts'].remove(d)
                delete_images(d.get('photos', []) + (d['project']['photos'] if d['kind'] == 'project' else []))
                save()
                reply(f'Thrown away: {label} [RJ-{d["token"]}]', f'OK, "{label}" was thrown away. Nothing on the website changed.')
            elif ims:
                if d['kind'] == 'project':
                    pr = d['project']
                    pr['photos'] += save_images(ims, pr['photos'][0][0].rsplit('_', 1)[0], len(pr['photos']) + 1)
                elif d['kind'] == 'add':
                    d['photos'] += save_images(ims, d['stem'], d['next'])
                    d['next'] += len(ims)
                save()
                reply(f'Updated preview: {label} [RJ-{d["token"]}]',
                      f'Added {len(ims)} more photo(s). Updated preview:\n{url}preview-{d["token"]}.html{d["anchor"]}\n\n'
                      'Reply YES to publish it, or NO to throw it away.', wait=(f'{url}preview-{d["token"]}.html', None))
            else:
                reply(f'Re: {label} [RJ-{d["token"]}]', 'I didn\'t understand that reply. Reply YES to publish it, or NO to throw it away.')
        save_outbox(outbox)
        return

    token = secrets.token_hex(4)
    subj = clean_subject(raw_subject)

    if re.match(r'^(update\s+)?contact\b', subj, re.I):  # ----- contact update
        new = {}
        for key, field in (('phone', 'phone'), ('cell', 'phone'), ('email', 'email'), ('e-mail', 'email'),
                           ('service area', 'service_area'), ('area', 'service_area')):
            m = re.search(r'(?im)^\s*' + key + r'\s*[:\-]\s*(.+)$', text)
            if m and field not in new:
                v = m.group(1).strip().rstrip('.')
                new[field] = '' if v.lower() in ('none', 'remove', 'delete', 'blank', 'n/a') else v
        if 'phone' not in new:
            m = re.search(r'\(?\b\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}\b', text)
            if m:
                new['phone'] = m.group(0)
        if 'email' not in new:
            m = re.search(r'[\w.+-]+@[\w-]+\.[\w.-]+', text)
            if m:
                new['email'] = m.group(0)
        if not new:
            reply(f'Re: {raw_subject}', 'I couldn\'t find any contact details in that email. Write them like this, one per line:\n\n'
                  'Phone: 936-555-0100\nEmail: name@example.com\nArea: Polk and San Jacinto counties\n\n'
                  'Write "Phone: none" to take a detail off the site.')
        else:
            lines = '\n'.join(f'  {k.replace("_", " ").title()}: {v or "(removed)"}' for k, v in new.items())
            d = dict(token=token, kind='contact', contact=new, label='Contact details', anchor='#contact',
                     sender=sender, created=when.isoformat())
            site['drafts'].append(d)
            save()
            reply(f'Preview: contact details [RJ-{token}]',
                  f'Here is how the contact section will look with these changes:\n{lines}\n\n'
                  f'Preview: {url}preview-{token}.html#contact\n\nReply YES to put it on the website, or NO to throw it away.',
                  wait=(f'{url}preview-{token}.html', None))
        save_outbox(outbox)
        return

    # ----- new project, or more photos for a project already on the site
    if not ims:
        reply(f'Re: {raw_subject}', 'I didn\'t find any photos in that email, so nothing changed. '
              'Attach a few photos, put the project name in the subject, and a few words about it in the message.')
        save_outbox(outbox)
        return
    section = 'homes'
    m = re.match(r'^other(?:\s+work)?\s*[:\-]\s*(.*)$', subj, re.I)
    if m:
        section, subj = 'other', m.group(1)
    name = sentence_case(subj) or f'Project posted {MONTHS[when.month - 1]} {when.year}'
    existing = next((b for b in site['homes'] + site['other'] if b['name'].lower() == name.lower()), None)
    posted = f'{MONTHS[when.month - 1]} {when.day}, {when.year}'
    if existing:
        stem = f'{existing["id"]}_{slug(existing["name"])}_{token}'
        photos = save_images(ims, stem)
        d = dict(token=token, kind='add', target=existing['id'], photos=photos, stem=stem, next=len(photos) + 1,
                 label=existing['name'], anchor='#' + existing['id'], sender=sender, created=when.isoformat())
        site['drafts'].append(d)
        save()
        reply(f'Preview: more photos for {existing["name"]} [RJ-{token}]',
              f'"{existing["name"]}" is already on the website, so I\'ll add these {len(photos)} photo(s) to it.\n\n'
              f'Preview: {url}preview-{token}.html#{existing["id"]}\n\nReply YES to publish, or NO to throw it away.',
              wait=(f'{url}preview-{token}.html', None))
        save_outbox(outbox)
        return

    facts, year, progress = facts_from(text)
    pid = 'e' + when.strftime('%Y%m%d') + token[:3]
    photos = save_images(ims, f'{pid}_{slug(name)}')
    proj = dict(id=pid, name=name, facts=facts, features='', desc=tidy(text), posted=posted,
                sort=year or when.year, progress=progress, thumb=photos[0][0], photos=photos)
    d = dict(token=token, kind='project', section=section, project=proj, label=name, anchor='#' + pid,
             sender=sender, created=when.isoformat())
    site['drafts'].append(d)
    save()
    where = 'Complete homes' if section == 'homes' else 'Other work'
    fl = '\n'.join(f'  {k}: {v}' for k, v in facts) or '  (none found)'
    reply(f'Preview: {name} [RJ-{token}]',
          f'Here is your new project, "{name}", with {len(photos)} photo(s), under "{where}".\n\n'
          f'Details picked up from your email:\n{fl}\n\nDescription:\n  {proj["desc"] or "(none)"}\n\n'
          f'Preview: {url}preview-{token}.html#{pid}\n\n'
          'Reply YES to put it on the website, or NO to throw it away. '
          'You can also reply with more photos to add them.',
          wait=(f'{url}preview-{token}.html', None))
    save_outbox(outbox)


def save_outbox(outbox):
    json.dump(outbox, open(P('outbox.json'), 'w'), indent=1)
    for o in outbox:
        print('reply:', o['subject'])


if __name__ == '__main__':
    main(sys.argv[1])
