import { getChatGPTUser } from "../chatgpt-auth";
import { PLATO_HTML } from "./plato-html";

export const dynamic = "force-dynamic";

// Plato — the Round Table board for S4 Disclosure game development.
// Owner-only: Cloudflare Access identity + SPARTANEO_ADMIN_EMAILS allowlist.
// getChatGPTUser() trusts the cf-access-authenticated-user-email header when
// CLOUDFLARE_ACCESS_AUTH_ENABLED=true, so this route works on standalone
// Cloudflare once Cloudflare Access protects it. Anonymous visitors get a
// 404 — there is no redirect to the Sites-only /signin-with-chatgpt route,
// which does not exist outside ChatGPT Sites.
export async function GET() {
  const user = await getChatGPTUser();
  if (!user) {
    return new Response("Not found", { status: 404 });
  }
  const allowed = (process.env.SPARTANEO_ADMIN_EMAILS || "")
    .split(",")
    .map((value) => value.trim().toLowerCase());
  if (!allowed.includes(user.email.toLowerCase())) {
    return new Response("Not found", { status: 404 });
  }
  return new Response(PLATO_HTML, {
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "private, no-store",
    },
  });
}
