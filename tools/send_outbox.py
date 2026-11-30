"""Send the replies in outbox.json through the Cloudflare Worker, once the page they link to is live.

Env: WORKER_URL, INBOX_SECRET.  A reply waits (up to 6 minutes) until its wait_for page
loads and, if wait_text is set, contains that text, so Robert's links work when he taps them.
"""
import json, os, sys, time, urllib.request

out = json.load(open('outbox.json')) if os.path.exists('outbox.json') else []
for o in out:
    if o.get('wait_for'):
        for _ in range(36):
            try:
                req = urllib.request.Request(o['wait_for'] + ('&' if '?' in o['wait_for'] else '?') + 'v=' + str(time.time()),
                                             headers={'Cache-Control': 'no-cache', 'User-Agent': 'rj-site-check'})
                body = urllib.request.urlopen(req, timeout=20).read().decode('utf-8', 'replace')
                if not o.get('wait_text') or o['wait_text'] in body:
                    break
            except Exception:
                pass
            time.sleep(10)
        else:
            print('page not live yet, sending anyway:', o['wait_for'])
    data = json.dumps({k: o[k] for k in ('to', 'subject', 'text', 'in_reply_to')}).encode()
    req = urllib.request.Request(os.environ['WORKER_URL'].rstrip('/') + '/notify', data=data, method='POST',
                                 headers={'Authorization': 'Bearer ' + os.environ['INBOX_SECRET'],
                                          'Content-Type': 'application/json', 'User-Agent': 'rj-site-bot'})
    r = urllib.request.urlopen(req, timeout=30)
    print('sent', r.status, o['subject'])
