"""Report the result of tools/publish.py back to the upload Worker (which emails Jeremy).

Usage: python3 tools/notify.py done|failed     (inside GitHub Actions, after publish.py)
'done' first waits (up to 6 minutes) until the change shows on the live site.
"""
import json, os, sys, time, urllib.request

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from publish import oidc_token


def live(link, text):
    page = link.split('#')[0]
    for _ in range(36):
        try:
            req = urllib.request.Request(f'{page}?v={time.time():.0f}', headers={'Cache-Control': 'no-cache', 'User-Agent': 'rj-site-check'})
            body = urllib.request.urlopen(req, timeout=20).read().decode('utf-8', 'replace')
            if not text or text in body:
                return True
        except Exception:
            pass
        time.sleep(10)
    return False


def post(path, data):
    req = urllib.request.Request(os.environ['WORKER_URL'].rstrip('/') + path, data=json.dumps(data).encode(), method='POST',
                                 headers={'Authorization': 'Bearer ' + oidc_token(), 'Content-Type': 'application/json',
                                          'User-Agent': 'rj-site-bot'})
    print(urllib.request.urlopen(req, timeout=30).read().decode())


if sys.argv[1] == 'done':
    r = json.load(open('result.json'))
    r['live'] = live(r['link'], r.get('wait_text'))
    post('/api/gh/done', r)
else:
    post('/api/gh/failed', {'change_id': os.environ.get('CHANGE_ID', ''), 'run_url': os.environ.get('RUN_URL', '')})
