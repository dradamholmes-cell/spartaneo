# Spartaneo Priority Zero Migration — Report (2026-12-11 evening)

## Status: staging NOT deployed — transport blocker, production untouched

Leo was present and tapped Allow. The prepared one-shot Cloudflare execute fired at
~17:50 EST and aborted cleanly: `chunk0 fetch status 403, uploaded 8` (embedded items
only). No deployment was created. Production DNS/hosting untouched; ChatGPT Sites
deployment intact.

### Root cause (verified this run)
The Cloudflare connector `execute` sandbox cannot fetch ANY external URL. Test call:
`example.com`, `spartaneo.com`, `raw.githubusercontent.com` all returned **403**.
Only `cloudflare.request()` (Cloudflare API) and fetch to `api.cloudflare.com` work.
Therefore the 38 chunk tarballs (590MB) can never be pulled into the execute sandbox,
regardless of where they are hosted. The original chunk links also 403 from the VM
(expired early / blocked), so all 38 chunks were re-published to Muse storage in
2 batched approvals; fresh links in `staging-tools/chunk-urls.jsonl`, expire
2026-12-12 ~02:50 UTC / 21:50 EST. Those links are useful for a Mac-side download,
not for execute.

Data can only enter `execute` through its code argument (~128KB), so uploading the
626MB bundle that way would take thousands of approval cards. Not viable, not attempted.

### Correct deploy route (next step, needs Mac/browser lane)
Use Leo's Mac, where Cloudflare dashboard Direct Upload already worked (JANUS test
2026-12-07), or wrangler authenticated on the Mac:
1. Get `staging/` onto the Mac: download the 38 chunk links above before ~21:50 EST
   and untar, or transfer chunks VM→Mac (each ~15MB, under the 50MB cap).
2. Cloudflare dashboard → Pages → `spartaneo-site` → Create deployment → Direct Upload
   the `staging/` folder contents (630 files, `_worker.js` at root), branch/preview
   label `migration-staging-2026-12-11`. Do NOT attach custom domains.
   (Or: `wrangler pages deploy staging --project-name spartaneo-site --branch migration-staging-2026-12-11`.)
3. Run validation (below) against the preview URL vs live.
4. Only after Leo approves the validation report: production switch (below).

Deploy guard: `scripts/deploy-guard.sh` in repo passed for Cloudflare target earlier.
Priority Zero: Cloudflare only; if this route fails, stop and report — never substitute
ChatGPT Sites/OpenAI or any other host.

## What is built and locally validated
- Backup: `backup/live-site/` 930 files / 681MB, all 5 Sites hostnames + trippy;
  Cloudflare snapshot with exact rollback DNS in `backup/cloudflare/`.
- Inventory: `inventory/INVENTORY.md`, `URLS.txt` (961 lines), per-host lists,
  crawl JSONL, redirect probes, shirt verification.
- Staging bundle `staging/`: 630 manifest entries, all present on disk (verified),
  `_worker.js` 41,819B syntax-checked, 94 probed-live redirects, 67 canonical pages,
  exact 9-byte 404s, API snapshots, dynamic shells.
- Shirts: captured catalog exactly **87 shirts, all $14.68**, Christmas top-5 in display
  order (SANTA'S SACK IS HUGE, SANTA'S HO HO HOES, ASK ABOUT MY BIG PACKAGE,
  MERRY KRAMPUS, THIS IS CHRISTMAS!). Mechanism preserved: homepage fetches
  `/api/trippy/products?refresh=1&catalog=complete-v1`; staging serves the captured
  snapshot of that exact response. Card clicks `/trippy/product/<hex>` mapped for all
  87 in `_worker.js`, including the live Christmas bug (5 Christmas → generic
  `spartaneo.printify.me/products`; other 82 → exact product pages). Preserve-or-fix
  is Leo's call. NOTE: catalog is a snapshot — live Printify freshness in production
  needs a re-issued Printify token + server handler; public Printify parse only yields
  24 links and cannot reproduce the 87, so it was not implemented. Legacy repo catalog
  code was NOT used.
- Bigfoot mannequin `/environment/bigfoot-mannequin.webp` in bundle, 375,234B,
  md5 `4ef6f9e0e14c9ac9f6ae06c4921d954a` (byte-identical to live, verified).
  Binary still pending GitHub upload via Mac (connector corrupts binary);
  local copy `~/workspace/design-your-shirt/repo-source/public/environment/bigfoot-mannequin.webp`.
- No ChatGPT Sites dependency in staging worker (only a comment + `/tools` sign-in
  redirect reproduced then 404'd; `/tools*`, `/plato*`, `/studio*` → 404 on staging,
  documented; non-GET → 501).

## Validation still to run once staging URL exists
URL-by-URL table live vs staging (every path/anchor/trailing-slash/case/query pattern
from `inventory/URLS.txt` + `redirect-probes.json`), shirt section proof (87,
Christmas top, $14.68, search/filter, Printify redirects), fitting-room render,
live-vs-staging shirt screenshots. Reads are plain HTTPS, no connector calls.

## What the other hostnames serve today
- `www.spartaneo.com` — 308 → apex same path; favicon/manifest 200.
- `comics.spartaneo.com` — 308 → `https://www.spartaneo.com<same path>` for everything.
  Redirect-only, no own content. (Worker route `spartaneo-comics-redirect` exists but
  DNS is unproxied so it never fires; if proxied at cutover it would swallow the site —
  decide route removal first.)
- `leolabs.spartaneo.com` — same Sites app; `/` → `/leolabs` → `/leolabs-v8` beat maker.
- `studio.spartaneo.com` — entirely behind ChatGPT sign-in (auth.openai.com OAuth).
  Content NOT backed up, cannot reproduce without Leo sign-in. Stop-and-report.
- `trippy.spartaneo.com` — 302 → `https://spartaneo.com/trippy`, path dropped.
Leo decides switch order for www/comics/leolabs/studio at the staging checkpoint.

## Production switch steps (only after Leo approves validation)
1. Confirm staging validation table clean (or discrepancies accepted by Leo).
2. In Cloudflare Pages `spartaneo-site`, promote/attach custom domains one at a time
   in Leo's chosen order, starting with apex `spartaneo.com` (replace CNAME
   `custom-domains.chatgpt.site` with Pages target; exact current records/IDs in
   `backup/cloudflare/CLOUDFLARE-SNAPSHOT.md`). Keep Worker routes (`/plato*`,
   `/studio*`, shirt-links, etc.) as-is; check `/plato` precedence after switch.
3. Verify production: homepage, #shirts 87/Christmas/$14.68, product redirects,
   fitting room, comics readers, 404 behavior.
4. Do NOT delete the ChatGPT Sites deployment until Leo verifies and approves removal.
   Remove `.openai/hosting.json` from repo at that point (deploy guard fails until then).

## Rollback
Restore the exact DNS records from `backup/cloudflare/CLOUDFLARE-SNAPSHOT.md`
(apex/www/comics/leolabs/studio CNAME `custom-domains.chatgpt.site` with original
proxy states) and detach Pages custom domains. Sites deployment remains intact until
Leo approves deletion, so rollback is a DNS-only operation.

## Cannot be reproduced exactly (stop-and-report discrepancies)
1. `studio.spartaneo.com` + `/tools*` behind ChatGPT auth — not backed up.
2. 5 Christmas shirt redirects → generic `/products` (live bug, preserved in staging).
3. API databases (books/board/code-projects/suggestions/orders/arcade/wrestling rooms)
   — only public GET snapshots captured; needs reimplementation + Leo-controlled export.
4. `/stores/:slug`, `/lab/:slug` user-project slugs not enumerable publicly.
5. Shirt catalog freshness — snapshot until Printify token re-issued.

## Connector calls used this run
1 Cloudflare execute (deploy attempt, aborted clean), 2 Muse-storage batch publishes
(38 chunks), 1 Cloudflare execute (fetch-capability test). GitHub: see below.
