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

## Phone upload page (upload.rjrolin.com)
Robert adds projects, adds photos to a project, and edits contact details from his phone.
`rjrolin.com/upload` redirects there.

- **Site data** lives in `data/site.json` (homes, other work, cover) and `tools/config.json` (contact details). `python3 tools/render.py` rebuilds `index.html` from them. `build_site.py` is only needed to rebuild everything from the original Facebook photo zips.
- **Flow:** the page (`worker/src/page.js`) shrinks photos in the phone's browser (this also drops GPS data) and uploads them to the Cloudflare Worker (`worker/src/index.js`), which keeps them in KV for 2 days. Publish sends a `repository_dispatch`; `.github/workflows/site-update.yml` runs `tools/publish.py` (makes the 3 image sizes, updates the data, renders, commits), then `tools/notify.py` waits until the change is live and tells the Worker, which emails Jeremy with a one-tap undo link.
- **Security:** 6-digit PIN (Worker secret), 5 wrong tries locks it for an hour and emails Jeremy; sign-in lasts 30 days (signed HttpOnly cookie). The workflow authenticates to the Worker with its GitHub OIDC token, so there is no shared secret. Nothing secret is in this repo.
- **Cloudflare settings:** Worker `rj-rolin-contractors` (deployed by Cloudflare Workers Builds from `worker/` on every push to main) with custom domain `upload.rjrolin.com`; secrets `PIN` and `GITHUB_TOKEN` (fine-grained, this repo only, Contents: read and write); variable `ADMIN_EMAIL`; KV binding `KV`; send-email binding `MAILER`. Email Routing must be on for rjrolin.com with `ADMIN_EMAIL` verified as a destination address.
- **Change the PIN:** Cloudflare > Workers & Pages > rj-rolin-contractors > Settings > Variables and secrets > PIN. Changing it signs out every phone.
- **Local test:** `cd worker && npm install && npx wrangler dev` with a `.dev.vars` file (`PIN=`, `GITHUB_TOKEN=`, `ADMIN_EMAIL=`, optional `GH_API=` for a mock GitHub API).
