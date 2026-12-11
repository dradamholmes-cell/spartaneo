# Priority Zero spartaneo.com migration — STATE (paused 2026-12-11 ~14:20 EST, Leo: no more connector calls until resumed)

## Done
- Backup: backup/live-site/ 930 files / 681MB, all 5 Sites hostnames + trippy; per-host dirs; quarantined raw first crawl backup/live-site-raw-first-crawl/ (2.4GB, pending Leo approval to delete).
- Inventory: inventory/INVENTORY.md, URLS.txt (961 lines), per-host URL lists, crawl jsonl, page-identity.json, redirect-probes.json, shirts/redirect-verification.json.
- Cloudflare snapshot: backup/cloudflare/CLOUDFLARE-SNAPSHOT.md + 13 raw JSON; exact rollback DNS records/IDs; Worker routes; /plato precedence proven.
- Repo snapshot: backup/repo/REPO-SNAPSHOT.md; HEAD 7d2b94ad; deploy guard present; repo shirt code legacy/broken — not to deploy.
- Shirts mechanism: GET /api/trippy/products?refresh=1&catalog=complete-v1; captured JSON; 87 shirts $14.68 Christmas top; live bug 5 Christmas redirects generic.
- Bigfoot mannequin captured byte-identical (md5 4ef6f9e0e14c9ac9f6ae06c4921d954a) in backup + staging/environment/.
- Staging bundle assembled LOCALLY: staging/ 630 files / 626MB, _worker.js, api snapshots incl trippy; staging-tools/ build/deploy scripts + chunks + manifest.

## Not done / unknown at pause
- Staging deployment to Cloudflare: deploy scripts/logs exist in staging-tools/ but NO staging URL confirmed in any report yet; validation/ is empty. Treat as NOT deployed/validated until child state report confirms.
- GitHub commit of migration source: not confirmed.
- Validation (URL-by-URL, shirt proof, screenshots): not done.
- REPORT.md: not written.
- Production DNS: untouched (by design). Sites deployment intact.

## Remaining connector calls if batched
1. One Cloudflare deploy operation (single execute/script run uploading staging bundle to spartaneo-site Pages) — ideally 1 approval.
2. One GitHub snapshot-push commit (all migration files) — 1 approval.
3. Validation reads are plain HTTPS to staging/live (no connector). Screenshots local.
Total: ~2 connector operations if batched properly.

## Discrepancies awaiting Leo
- /tools* + studio.spartaneo.com behind ChatGPT auth; content/DBs/secrets not backed up.
- Christmas shirt redirect bug preserve-or-fix.
- Printify token re-issue needed for live catalog freshness in production.
- Comics cutover: Worker route would swallow site if proxied.
- Other 4 hostnames switch order.
- Mannequin binary pending GitHub upload via Mac (housekeeping).
- Design-your-shirt /design page lands after validation; check path conflict then.

## Child agent exact state (Phase C+D, appended at pause)
- Bundle: `staging/` 630 manifest entries (~654MB raw), `_worker.js` 41,819B syntax-checked:
  94 probed-live redirects, 67 canonical pages, 9-byte 404s, API snapshots
  (`/api/trippy/products|config`, `/api/izzy-products`, `/api/arcade/lobby`, books-social,
  code-projects-live, derived `/api/izzy-product/<id>` without options detail), dynamic shells
  in `staging/_shells/`, `/trippy/product/<hex>` mapping all 87 incl. Christmas bug preserved.
  `/tools*`,`/plato*`,`/studio*` → 404 on staging (documented). Non-GET → 501.
- Shirts: captured snapshot exactly (87, Christmas top-5, $14.68). Public Printify parse
  tested — only 24 product links, cannot reproduce 87 — not implemented. No legacy repo catalog.
- Mannequin `/environment/bigfoot-mannequin.webp` in bundle: 375,234B, sha256 3a41a675…c6ddd0e,
  md5 4ef6f9e0e14c9ac9f6ae06c4921d954a. No file >25MiB Pages limit (largest GLB 21.86MB); no R2.
- `/design` is 404 live today — no staging path conflict yet.
- **Deployment: NOT created.** Embedded items uploaded to Pages asset store (worker, products,
  config, lobby, shells). ⚠️ BUG: media batches fetched live from inside execute → 403 bot
  protection, but script still called upsert-hashes, so asset store believes ~622 hashes present
  with no content. Chunk force-upload required on resume — do NOT trust check-missing.
- Transport chunks `staging-tools/chunks/chunk-00..37.tar.gz` published to Muse storage,
  links `staging-tools/chunk-urls.jsonl`, **expire 2026-12-11 ~23:15 UTC / 18:15 EST**.
  Chunks 0–35 attempted (skipped due to bug), 36–37 not reached.
- GitHub: no branch, no commit, `.openai/hosting.json` untouched. Snapshot-push cannot delete;
  branch + 1 snapshot commit + 1 delete_file = 2–3 calls.
- Validation/REPORT.md: not done. Screenshots: no python playwright; chromium cache present.
- Resume batching: ideally 1 Cloudflare execute (force-upload 38 chunks + create deployment,
  return URL; runtime/memory risk → fallback 4 executes), 2–3 GitHub calls, rest local.
  **Total ~4–6 connector calls** (+2 storage re-publish if chunk links expired).
