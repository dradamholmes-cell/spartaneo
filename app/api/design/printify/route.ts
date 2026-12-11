/**
 * Send-to-print for /design — server-side Printify integration.
 *
 * Flow (Printify API, https://developers.printify.com/):
 *   1. POST /v1/uploads/images.json            — upload the 4500x5400 PNG
 *   2. POST /v1/shops/{shop_id}/products.json  — create the product
 *   3. POST /v1/shops/{shop_id}/products/{id}/publish.json — publish it
 *   4. Return the storefront URL so the browser can redirect to checkout.
 *
 * The exported PNG already has placement/opacity/rotation baked in at full
 * print-area size, so the product's front placeholder is x=0.5, y=0.5,
 * scale=1, angle=0.
 *
 * Required environment (set as Cloudflare secrets/vars — NEVER in the repo,
 * never in browser code):
 *   PRINTIFY_API_TOKEN        Personal Access Token (My Profile > Connections)
 *   PRINTIFY_SHOP_ID          Spartaneo shop id (GET /v1/shops.json)
 *                             — NOT the "API DEAD — Legacy API Store" shop
 *   PRINTIFY_BLUEPRINT_ID     Gildan 5000 blueprint id
 *   PRINTIFY_PRINT_PROVIDER_ID  Printify Choice provider id for that blueprint
 *   PRINTIFY_VARIANT_IDS      JSON map "Color:Size" -> variant id, e.g.
 *                             {"Black:S":123,"Black:M":124,...}
 * Optional:
 *   PRINTIFY_STOREFRONT_BASE  default "https://spartaneo.printify.me/product/"
 *
 * Until those exist this route returns 501 printify_not_configured and the
 * /design page falls back to the print-file download. No product is created
 * and no money moves in that state.
 *
 * Before public launch add abuse controls (Turnstile + rate limit): every
 * successful call creates a real product in Leo's store.
 */

const COLORS = ["Black", "White", "Navy", "Forest", "Maroon", "Sand"];
const SIZES = ["S", "M", "L", "XL", "2XL", "3XL", "4XL", "5XL"];
// Leo's existing Spartaneo pricing pattern, in cents.
const PRICE_CENTS: Record<string, number> = {
  S: 1468, M: 1468, L: 1468, XL: 1468,
  "2XL": 1677, "3XL": 1791, "4XL": 1847, "5XL": 1846,
};
const MAX_IMAGE_BASE64 = 20_000_000; // ~15 MB PNG ceiling

type PrintifyConfig = {
  token: string;
  shopId: string;
  blueprintId: number;
  printProviderId: number;
  variantIds: Record<string, number>;
  storefrontBase: string;
};

function readConfig(): { config: PrintifyConfig } | { missing: string[] } {
  const missing: string[] = [];
  const token = process.env.PRINTIFY_API_TOKEN || "";
  const shopId = process.env.PRINTIFY_SHOP_ID || "";
  const blueprintId = Number(process.env.PRINTIFY_BLUEPRINT_ID || "");
  const printProviderId = Number(process.env.PRINTIFY_PRINT_PROVIDER_ID || "");
  let variantIds: Record<string, number> = {};
  try {
    variantIds = JSON.parse(process.env.PRINTIFY_VARIANT_IDS || "{}");
  } catch {
    variantIds = {};
  }
  if (!token) missing.push("PRINTIFY_API_TOKEN");
  if (!shopId) missing.push("PRINTIFY_SHOP_ID");
  if (!blueprintId) missing.push("PRINTIFY_BLUEPRINT_ID");
  if (!printProviderId) missing.push("PRINTIFY_PRINT_PROVIDER_ID");
  if (!Object.keys(variantIds).length) missing.push("PRINTIFY_VARIANT_IDS");
  if (missing.length) return { missing };
  return {
    config: {
      token,
      shopId,
      blueprintId,
      printProviderId,
      variantIds,
      storefrontBase:
        process.env.PRINTIFY_STOREFRONT_BASE ||
        "https://spartaneo.printify.me/product/",
    },
  };
}

async function printify(
  config: PrintifyConfig,
  method: string,
  path: string,
  body: unknown,
) {
  const res = await fetch(`https://api.printify.com/v1${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${config.token}`,
      "Content-Type": "application/json",
      "User-Agent": "spartaneo-design-your-shirt",
    },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, data };
}

export async function GET() {
  const result = readConfig();
  if ("missing" in result) {
    return Response.json({
      ok: false,
      code: "printify_not_configured",
      missing: result.missing,
    });
  }
  return Response.json({ ok: true, configured: true });
}

export async function POST(request: Request) {
  const result = readConfig();
  if ("missing" in result) {
    return Response.json(
      {
        ok: false,
        code: "printify_not_configured",
        missing: result.missing,
        message:
          "Send-to-print needs Leo's Printify API token and shop configuration. See docs/design-your-shirt.md.",
      },
      { status: 501 },
    );
  }
  const config = result.config;

  let payload: Record<string, unknown>;
  try {
    payload = await request.json();
  } catch {
    return Response.json({ ok: false, code: "bad_json" }, { status: 400 });
  }

  const imageBase64 = String(payload.imageBase64 || "");
  const color = String(payload.color || "Black");
  const size = String(payload.size || "L");
  const title = String(payload.title || "Custom Spartaneo Shirt").slice(0, 120);

  if (!COLORS.includes(color) || !SIZES.includes(size)) {
    return Response.json({ ok: false, code: "bad_color_or_size" }, { status: 400 });
  }
  if (!imageBase64 || imageBase64.length > MAX_IMAGE_BASE64) {
    return Response.json({ ok: false, code: "bad_image" }, { status: 400 });
  }
  // PNG signature check (iVBORw0KGgo = \x89PNG\r\n\x1a\n)
  if (!imageBase64.startsWith("iVBORw0KGgo")) {
    return Response.json({ ok: false, code: "image_must_be_png" }, { status: 400 });
  }

  // Enable every configured size for the chosen color so the customer can
  // still change size on the product page; the chosen size is just the
  // starting point.
  const variants = SIZES
    .map((s) => {
      const id = config.variantIds[`${color}:${s}`];
      return id
        ? { id, price: PRICE_CENTS[s], is_enabled: true }
        : null;
    })
    .filter(Boolean) as { id: number; price: number; is_enabled: boolean }[];

  if (!variants.length || !config.variantIds[`${color}:${size}`]) {
    return Response.json(
      { ok: false, code: "variant_not_configured", color, size },
      { status: 501 },
    );
  }

  // 1. Upload artwork to Leo's Printify media library.
  const upload = await printify(config, "POST", "/uploads/images.json", {
    file_name: "spartaneo-custom-design.png",
    contents: imageBase64,
  });
  if (!upload.ok || !upload.data?.id) {
    return Response.json(
      { ok: false, code: "printify_upload_failed", status: upload.status },
      { status: 502 },
    );
  }

  // 2. Create the product in the Spartaneo store.
  const created = await printify(
    config,
    "POST",
    `/shops/${config.shopId}/products.json`,
    {
      title,
      description:
        "Designed by a visitor in the Spartaneo Bigfoot Fitting Room. Gildan 5000 heavy cotton tee, printed on demand.",
      blueprint_id: config.blueprintId,
      print_provider_id: config.printProviderId,
      variants,
      print_areas: [
        {
          variant_ids: variants.map((v) => v.id),
          placeholders: [
            {
              position: "front",
              images: [
                { id: upload.data.id, x: 0.5, y: 0.5, scale: 1, angle: 0 },
              ],
            },
          ],
        },
      ],
    },
  );
  if (!created.ok || !created.data?.id) {
    return Response.json(
      { ok: false, code: "printify_create_failed", status: created.status },
      { status: 502 },
    );
  }
  const productId = String(created.data.id);

  // 3. Publish to the connected storefront.
  const published = await printify(
    config,
    "POST",
    `/shops/${config.shopId}/products/${productId}/publish.json`,
    {
      title: true,
      description: true,
      images: true,
      variants: true,
      tags: true,
      keyFeatures: true,
      shipping_template: true,
    },
  );

  // The storefront handle comes back on the product's `external` property
  // once Printify syncs it; until then there is no honest URL to redirect to.
  const external = created.data?.external || {};
  const storefrontUrl =
    typeof external.handle === "string" && external.handle.startsWith("http")
      ? external.handle
      : external.id
        ? `${config.storefrontBase}${external.id}`
        : null;

  return Response.json({
    ok: true,
    productId,
    published: published.ok,
    storefrontUrl,
    size,
    color,
  });
}
