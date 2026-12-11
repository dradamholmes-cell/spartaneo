# Design Your Own Shirt (`/design`)

Additive feature. It does not modify existing pages, URLs, navigation, or the
Printify shirt-catalog code. The catalog keeps pulling from Printify exactly
as before; this page is a new front door next to it.

## What it does

1. Visitor drops in a picture (drag/drop or file picker; PNG/JPG/WebP,
   transparency preserved).
2. The design appears instantly on a shirt worn by the Bigfoot mannequin —
   the existing fitting-room asset `/environment/bigfoot-mannequin.webp`
   (1024×1536), composited with the fitting room's print-area geometry
   (art x≈330→315, y=400, w≈365→387, h=385). If the asset is missing, a
   drawn Bigfoot fallback keeps the tool usable.
3. Controls: opacity, size, position (drag on the shirt + sliders),
   rotation, shirt color (black + basics), shirt size S–5XL with Leo's
   existing price pattern ($14.68 S–XL, $16.77 2XL, $17.91 3XL,
   $18.47 4XL, $18.46 5XL).
4. Print export: transparent PNG, 4500×5400, 300 DPI (pHYs chunk written
   explicitly), with placement/opacity/rotation baked in.
5. Send to print: `POST /api/design/printify` uploads the PNG to Printify,
   creates a Gildan 5000 product in the Spartaneo store, publishes it, and
   returns the storefront URL for redirect to checkout. The Printify token
   lives only in server environment variables, never in browser code.

## Files

- `app/design/page.tsx` — page shell/metadata at `/design`
- `app/design/DesignYourShirt.tsx` — the tool (canvas preview + controls)
- `app/api/design/printify/route.ts` — server-side Printify integration

## Send-to-print: what Leo still needs to supply

The integration is built but **not switched on**. Until the environment
below exists, the API returns `501 printify_not_configured` and the page
falls back to the print-file download. No product is created and no money
moves in that state.

Set these as Cloudflare secrets/vars (never commit them):

| Variable | Where it comes from |
| --- | --- |
| `PRINTIFY_API_TOKEN` | Printify → My Profile → Connections → generate Personal Access Token (shown once; valid 1 year) |
| `PRINTIFY_SHOP_ID` | `GET https://api.printify.com/v1/shops.json` with the token; pick the Spartaneo store — **never** the "API DEAD — Legacy API Store — DO NOT USE" shop |
| `PRINTIFY_BLUEPRINT_ID` | Catalog API: Gildan 5000 blueprint |
| `PRINTIFY_PRINT_PROVIDER_ID` | Catalog API: Printify Choice provider for that blueprint |
| `PRINTIFY_VARIANT_IDS` | JSON map `"Color:Size" -> variant id` from the blueprint/provider variants endpoint |
| `PRINTIFY_STOREFRONT_BASE` | Optional; defaults to `https://spartaneo.printify.me/product/` |

Open questions to confirm once the token exists:

- Does the Spartaneo storefront publish API-created products automatically,
  and does the product response carry `external.handle`/`external.id` for
  the `spartaneo.printify.me/product/...` redirect? The route already uses
  either when present and returns `storefrontUrl: null` honestly when not.
- GPSR/safety information: Printify's create-product example includes a
  `safety_information` field; confirm whether Leo's store requires it.
- Abuse controls before public launch: every successful send creates a real
  product, so add Turnstile + a rate limit, and consider a cleanup job for
  abandoned custom products. Printify's publish limit is 200 requests per
  30 minutes.

## Mannequin asset note

`/environment/bigfoot-mannequin.webp` is Leo's real Bigfoot mannequin
(1024×1536 WebP, 375,234 bytes, md5 4ef6f9e0e14c9ac9f6ae06c4921d954a),
recovered from the live site 2026-12-11. It must live at
`public/environment/bigfoot-mannequin.webp` in this repo and be served
same-origin; cross-origin loading from spartaneo.com fails, and the drawn
fallback is only for genuine load failure — never ship it as the mannequin.
Preview verified with the real asset:
https://5cfd5ae6.spartaneo-design-preview3.pages.dev/design/?demo=1
Note: the GitHub connector snapshot push is UTF-8-only and corrupts binary
files, so the WebP itself must be committed via git or the GitHub web upload,
not the connector.

## Hosting

Cloudflare Pages/Workers only (Priority Zero). Run `scripts/deploy-guard.sh`
before any deploy; if Cloudflare deployment fails, stop and report — never
substitute another host.
