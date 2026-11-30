# R J Rolin Contractors website

Static site (no server code). Open `index.html` to preview locally.

## Rebuild
`python3 build_site.py <complete_builds_dir> <original_portfolio_dir> <out_dir>` (script, `template.html` and `config.json` are in `tools/`). Contact details, the site address and the custom domain live in `config.json`; blank fields stay hidden.

## Custom domain (GitHub Pages)
1. In `config.json` set `custom_domain` (e.g. `rjrolincontractors.com`) and `site_url` (`https://rjrolincontractors.com/`), rebuild and push. This writes the `CNAME` file.
2. At the domain registrar add DNS records:
   - `A` records for `@`: 185.199.108.153, 185.199.109.153, 185.199.110.153, 185.199.111.153
   - `AAAA` records for `@` (optional): 2606:50c0:8000::153, 2606:50c0:8001::153, 2606:50c0:8002::153, 2606:50c0:8003::153
   - `CNAME` record for `www` pointing to `jeremy-j-davis.github.io`
3. In the repo: Settings > Pages > Custom domain, enter the domain, wait for the DNS check, then tick "Enforce HTTPS".

## Updates by email (projects@rjrolin.com)
Robert (and Jeremy) can add a project or change contact details by emailing projects@rjrolin.com.

- **Site data** lives in `data/site.json` (homes, other work, cover, pending drafts) and `tools/config.json` (contact details). `python3 tools/render.py` rebuilds `index.html` and the preview pages from them. `build_site.py` is only needed to rebuild everything from the original Facebook photo zips.
- **Flow:** Cloudflare Email Routing → Worker (`worker/`) checks the sender is allowed, stores the raw email in KV and fires a `repository_dispatch` → `.github/workflows/email-update.yml` runs `tools/inbox.py` (parses the email, resizes photos, strips photo location data, writes a draft and a `preview-<token>.html` page), commits, then `tools/send_outbox.py` emails the preview link back through the Worker once the page is live. Replying YES publishes, NO discards.
- **What an email can say:** see `tools/inbox.py` (top of file).
- **Settings:** repo variables `WORKER_URL`, `ALLOWED_SENDERS`, `ADMIN_EMAIL`; repo secret `INBOX_SECRET`. Worker: variable `ALLOWED_SENDERS`, secrets `GITHUB_TOKEN` (fine-grained, this repo, Contents: read and write) and `INBOX_SECRET`, KV binding `INBOX`, send-email binding `MAILER`. Reply addresses must be verified destination addresses in Email Routing.
