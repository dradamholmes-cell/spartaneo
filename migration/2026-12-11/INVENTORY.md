# Spartaneo Priority Zero — Live-Site Backup + Inventory (Task A)

Crawled 2026-12-11 (EST), owner-authorized, GET-only, no DNS/hosting changes, nothing deleted,
no purchases, no auth bypass. `/plato` noted only, not crawled.

## ⚠️ PROMINENT FLAGS

1. **ChatGPT Sites runtime is the origin for all five hostnames** (spartaneo.com, www, comics,
   leolabs, studio — CNAME `custom-domains.chatgpt.site`). Evidence: `X-Vinext-*` / `Vary: RSC,
   X-Vinext-Interception-Context…` headers on every response; vinext/React-Server-Components
   app (`/assets/*` rolldown bundles, RSC payload embedded in HTML); **`/tools`, `/tools/merch`,
   `/tools/book-runner` 307 → `/signin-with-chatgpt?return_to=…` → 302 `auth.openai.com/oauth/authorize`
   (client_id `oaiapp_…`, scope openid+profile+email)**; **studio.spartaneo.com is entirely behind
   that same ChatGPT sign-in** (different `oaiapp_…` client) — its content could NOT be backed up
   without sign-in and was not bypassed. Server-side APIs below run on the Sites runtime and hold
   the secrets (Printify/Stripe keys — names only in this doc, no values).
2. **T-shirt discrepancy (live bug, preserve-or-fix is Leo's call):** the 5 newest Christmas shirts
   redirect `/trippy/product/<id>` → `https://spartaneo.printify.me/products` (generic list),
   NOT their product pages. The other 82/87 redirect exactly to their `buy_url`. The Worker
   `spartaneo-shirt-links` mapping apparently lacks the 5 Christmas IDs and falls back to
   `/products`. Verified per-shirt in `inventory/shirts/redirect-verification.json`.
3. **First crawl exploded** into third-party sites (Wikimedia/Wikipedia etc. via external-asset
   link extraction; 21,140 URLs, 1,228× 429 from Wikimedia = hard stop, no further requests to
   them). That raw capture is quarantined untouched at `backup/live-site-raw-first-crawl/`
   (2.4 GB) with `inventory/crawl-raw-first.jsonl`; the clean re-crawl is the deliverable.
   Recommend Leo approve deleting the quarantine later — nothing was deleted by this task.

## Backup contents / verification

- `backup/live-site/` — **930 files, 681,363,789 bytes (652 MB)**. Homepage HTML 75,057 B
  non-empty, key assets spot-checked non-empty. Includes `_external/` (Printify mockups,
  raw.githubusercontent drum samples) captured as referenced assets.
- `backup/www.spartaneo.com/` 2 files · `backup/comics.spartaneo.com/` 1 file ·
  `backup/leolabs.spartaneo.com/` 5 files · `backup/studio.spartaneo.com/` 1 file (favicon) ·
  `backup/trippy.spartaneo.com/` 0 files (redirect-only).
- `inventory/URLS.txt` (961 lines, all hosts) + `URLS-<host>.txt`, `crawl-<host>.jsonl`
  (status/bytes/type/Location/sha256 per URL), `external-<host>.json`,
  `page-identity.json` (title/H1/anchors per page), `redirect-probes.json`,
  `inventory/shirts/` (catalog + display order + redirect verification).

## 👕 T-SHIRTS — exact mechanism (critical path)

- **Live pull, not static:** homepage `#shirts` grid (TrippyStore/RoomShirts chunks) fetches
  `GET /api/trippy/products?refresh=1&catalog=complete-v1` (`cache:no-store`; also
  `?collection=<t>&refresh=1&catalog=complete-v1`, default collection `public`). The Sites
  server-side handler pulls Printify (server-held Printify API key, name only) and returns
  `{data:[{id,title,image,price,buy_url,product_type,tags}], saved:false}`.
  **Exact response captured:** `backup/live-site/api/trippy/products.json` (38,289 B).
  Homepage SSR/RSC payload also embeds the same catalog (fallback snapshot in HTML).
- **Validation vs Dec 10 targets — PASS:** **87 shirts**, all `price:1468` = **$14.68**,
  all tagged `spartaneo:storefront:main` + `spartaneo:type:tee`. Display order = client sort
  **id descending**; top 5 displayed = SANTA'S SACK IS HUGE, SANTA'S HO HO HOES,
  ASK ABOUT MY BIG PACKAGE, MERRY KRAMPUS, THIS IS CHRISTMAS! (then Bigfoot 4).
  "New drops" filter = first 6 of that order. **Search + filter live:** "Search all shirts"
  text search, filters All shirts / New drops / Halloween (title-regex). Full display-order
  table: `inventory/shirts/catalog-display-order.json`.
- **Card click:** `href=/trippy/product/<Printify hex id>` → Cloudflare Worker
  `spartaneo-shirt-links` **302 → `https://spartaneo.printify.me/product/<numeric id>`**
  (= catalog `buy_url`). 82/87 exact; 5 Christmas → `/products` fallback (flag #2 above).
  Unknown 24-hex id → 302 `/products`; non-hex id → 404.
- **Images:** `https://images-api.printify.com/mockup/<id>/12124/102005/<slug>.jpg?camera_label=front-2&revision=…`
  (92 captured under `backup/live-site/_external/images-api.printify.com/`).
- **Fitting room:** `/environment/bigfoot-mannequin.webp` — **captured 375,234 B,
  sha256 `3a41a675e1903a67e50488654ea7af0e6dafba5780a1b79a522703f71c6ddd0e`** (was missed by
  crawler: backtick string in RoomShirts chunk; no fallback in UI). Also
  `ogb-arcade-room.webp`, `ogb-collector-room.webp` in same dir.
- **Native checkout also exists** (ShirtOptions chunk): `GET /api/trippy/config` (returns Stripe
  publishable key — public by design, value not reproduced here; response saved in backup),
  `POST /api/trippy/checkout`, `POST /api/trippy/shipping`, `GET /api/trippy/order/<id>`,
  page `/trippy/order/:id` ("Order update | Trippy T's"). Not exercised (no purchases).
- **Shop (broader merch):** `/shop` + `/shop/product/:id`, data `GET /api/izzy-products?storefront=main`
  → **163 products** (81 other, 11 hoodie, 11 sticker, 10 each pin/sweatshirt/t-shirt/framed-art/
  hat/wall-art); response captured `backup/live-site/api/izzy-products.json`.
  `/api/izzy-product/<id>`, `POST /api/merch/custom-page`, `POST /api/admin/merch/*` (admin, not fetched).

## Pages / sections (apex)

58 HTML pages with identity in `page-identity.json`. Highlights:
- Home `/` — anchors `#room` (fitting room), `#shirts`/`#collection` (shirt grid; note: no
  literal `id="shirts"` in SSR HTML — section id is client-rendered), `#suggestions`
  (suggestion form, `POST /api/suggestions`), `#featured`.
- Comics: `/read/<slug>/` ×10 (mikey-waylon, ogb-guide-to-river-city, bubba-license-to-purr-1,
  elias-meena, kyndall-beans-and-bubby, sleepy-star-sisters, issue-1..4),
  `/bubba-lenny-iii/read` (Lenny III, 34 pages), `/mostly-empty`, `/mostly-empty/read`
  (PDF reader, 193 pp), `/mostly-empty/48`, `/library/<slug>` ×14, `/share/<slug>` ×4.
  **All comic page images captured** (309 files, 74 MB: `/comics/<slug>/page-NNN.webp` +
  covers; 48-page edition 48 pages) — enumerated from reader `data-pages`/`max` configs,
  since pages load client-side. Mostly Empty PDFs captured (parts 1–4 + small).
- Storefront: `/shop`, `/shop/product/:id`, `/trippy` (307 → `/#shirts`), `/trippy/product/:id`
  (Worker redirect), `/trippy/order/:id`, `/ogb-threadz`, `/buy-now` (307 → `/`),
  `/support-izzy` (307 → `/`), `/go/mostly-empty/lulu`, `/go/mostly-empty/printify` (302 out).
- Experiments/games: `/arcade`, `/apps`, `/business`, `/music`, `/news` (+3 articles),
  `/in-progress`, `/boombox` (rap room; 30 beat MP3s via `/api/boombox-beats/<filename>`
  captured, 220 MB, 206 full-range), `/rap-room` (307 → `/boombox.html` → `/boombox`),
  `/leolabs` → `/leolabs-v8`, `/lab/:slug` (code projects; cypher/cypher2/leolabs-beat-lab-v7/
  ogb-news-red-sea live HTML captured), `/stores/:slug` (user code-project stores, data-driven,
  slugs not enumerable), `/games/ovi/` (+`/horde`), `/games/ogb-wrestling/` (+nwo-checklist;
  14 character GLBs via `/api/wrestling-assets/<id>` captured, ~250 MB),
  `/games/ogb-bowling/`, `/games/ogb-cart-league`, `/games/sullys-soiree`, `/hatchet`,
  `/games/defcon-overdrive` (307 → `www…/hatchet`), `/revenge/` + `/revenge/editor`,
  `/book-manager?tab=books` (OGB Studio), `/launch-stats`, `/suggestions-inbox`,
  `/tools*` (ChatGPT-auth gated, see flag #1).
- Worker routes (compliant, noted): `/plato*` (not crawled), `/studio` apex 200
  "Spartaneo Music Studio", `/game/` 308 → `/game`, `www/carson` 200, `/comics/` 308 → `/comics`.

## URL behavior (exact-preservation table inputs)

- www: pages **308 → apex same path**; but `/favicon.png`, `/manifest.webmanifest` serve 200 on www.
  http → https 302. Apex canonical.
- Trailing slash: `/trippy/` 308 → `/trippy`; `/rap-room/` 308 → `/rap-room`;
  `/read/mikey-waylon` 307 → `/read/mikey-waylon/` (readers REQUIRE trailing slash);
  `.html` variants 307 → extensionless (`/boombox.html`, `/leolabs-v8.html`, `/revenge/editor.html`,
  `/games/ovi/horde.html`, nwo-checklist.html).
- Case-sensitive: `/TRIPPY`, `/Trippy` → 404. `/index.html` → 404. `//trippy` → 404.
- Query: unknown query ignored (200, same page); `/book-manager?tab=books|bogus` both 200.
- 404: unknown path/asset/API → **404, 9-byte text/plain** (no SPA fallback except `/lab/:slug`
  unknown slug → 200 "Project not published."). `/favicon.ico` 404 (only favicon.png exists).
  `/cover.webp` referenced by readers → 404 live (relative-cover bug; real covers under `/comics/<slug>/`).
- Redirects inventory: every 301/302/307/308 + Location in `URLS.txt`/`crawl-*.jsonl`;
  behavior probes in `redirect-probes.json`. (Comics/trippy subdomain probe retries errored
  and an approval timed out, so those rely on crawl records — which are complete for both.)

## Other hostnames

- **www.spartaneo.com** — 308 → apex (path-preserving); static favicon/manifest 200.
- **comics.spartaneo.com** (unproxied) — **308 → `https://www.spartaneo.com<same path>`** for
  everything tested incl. robots/sitemap/favicon. Redirect-only; no own content.
- **leolabs.spartaneo.com** (unproxied) — same Sites app: `/` 302 → `/leolabs` 308 →
  `/leolabs-v8.html` 307 → `/leolabs-v8` 200 (beat maker; page captured). robots/sitemap/
  manifest identical to apex. Unknown path 404.
- **studio.spartaneo.com** (unproxied) — `/` 307 → `/signin-with-chatgpt?return_to=%2F` →
  auth.openai.com OAuth. Own favicon.png (2,790 B, captured); robots/sitemap/manifest 404.
  **Content behind ChatGPT auth — cannot back up / reproduce without Leo sign-in. STOP-AND-REPORT.**
- **trippy.spartaneo.com** — **302 → `https://spartaneo.com/trippy` for every path**
  (path dropped, incl. `/product/32063388`, robots, favicon). Redirect-only.
  Shirt product links live on apex/www `/trippy/product/<hex>` (Worker), format above.

## APIs / forms / data (Sites-runtime dependencies)

GET captured: `/api/trippy/products…`, `/api/trippy/config`, `/api/izzy-products?storefront=main`,
`/api/arcade/lobby`, `/api/books/<slug>/asset/social` ×14 (JPEG), `/api/code-projects/<slug>/live` ×4,
`/api/boombox-beats/<file>` ×30, `/api/wrestling-assets/<id>` ×14.
Recorded, not fetched (auth/POST/admin): `/api/admin/*` (designs, merch create/plan/publish/
repair/unpublish/health/import), `/api/books` + `/api/games` (header `x-ogb-book-key`),
`/api/board/*` (auth header), `/api/code-projects/*` CRUD/publish/source?mode=draft,
`/api/suggestions` POST + `?key=` GET, `/api/launch/events` POST, `/api/launch/stats` (key header),
`/api/arcade/lobby` POST, `/api/wrestling/rooms/*`, `/api/ovi-lobby?code=`,
`/api/trippy/checkout|shipping` POST, `/api/merch/custom*` POST.
Forms: homepage suggestion form (JS POST `/api/suggestions`, optional photo), boombox chat,
arcade lobby presence/chat, business lead section. No plain HTML form actions.
**JS-rendered content a static crawl misses:** shirt grid (API above), shop grid (izzy API),
comic pages (enumerated + captured), book-manager/board/code-project data (auth APIs),
arcade lobby, wrestling rooms, suggestions inbox data, launch stats data. Databases behind
these APIs are NOT in this backup — only public GET responses captured above.

## External dependencies (recorded; exact URLs in external-spartaneo.com.json)

- Printify: `spartaneo.printify.me/product/<numeric>` ×87 + `/products`, `images-api.printify.com`
  mockups ×92, `printify.com/app/products`, `help.printify.com`.
- Lulu: `www.lulu.com/shop/adam-holmes/…` ×27 book product pages.
- `raw.githubusercontent.com` ×201 (drum samples: tidalcycles/sounds-tr808-fischer, averagenative/0x808 — captured).
- `auth.openai.com` OAuth (tools + studio), Stripe.js/checkout (config endpoint),
  `leos-parlor.vercel.app`, `game.spartaneo.com` ×4, `cdn.jsdelivr.net`, `cdn.emulatorjs.org`
  (revenge), `fonts.googleapis.com` ×1, facebook.com ×2, github.com ×31 (links),
  wikimedia/wikipedia links ×5 (not fetched — 429 hard stop), reuters ×3 (news links),
  poly.pizza/polyhaven/kenney (asset credits/links).
- Cloudflare-injected: `/cdn-cgi/challenge-platform/…` bot script + email-decode on pages
  (not site content; will differ on native Cloudflare).

## Asset-audit result

Backtick/template string scan of all bundles vs disk: after follow-up captures, **no referenced
same-origin asset is missing** except `/cdn-cgi/*` (Cloudflare-injected), `/cover.webp` (404 live),
and query-versioned files saved with `__q-<hash>` suffix (present). Follow-ups captured:
bigfoot-mannequin, 10 merch covers, comic covers/pages, halloween-ville artwork,
neon-tunnel.webm, registry.json, boombox catalog+worker+30 MP3s, 14 wrestling GLBs,
7 lazy JS chunks + pdf worker (.mjs), mostly-empty-48 pages, game-shell/party-media CSS, lamejs.
Logs: `inventory/asset-audit*.json`, `comic-pages.json`, `boombox-beats.json`, `wrestling-assets.json`.

## Discrepancies that cannot be reproduced exactly (stop-and-report)

1. studio.spartaneo.com + `/tools*` content behind ChatGPT sign-in — not backed up, needs Leo.
2. 5 Christmas shirt redirects → generic `/products` (live Worker mapping gap).
3. API databases (books/board/code-projects/suggestions/orders/arcade/wrestling rooms) — only
   public GET snapshots captured; staging needs reimplementation + data export Leo controls.
4. `/stores/:slug` + `/lab/:slug` user-project slugs not enumerable from public surface.
