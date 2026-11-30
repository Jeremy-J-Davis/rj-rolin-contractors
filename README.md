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
