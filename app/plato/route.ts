import { requireChatGPTUser } from "../chatgpt-auth";
import { PLATO_HTML } from "./plato-html";

export const dynamic = "force-dynamic";

// Plato — the Round Table board for S4 Disclosure game development.
// Owner-only: same gate as /tools (ChatGPT sign-in + SPARTANEO_ADMIN_EMAILS allowlist).
export async function GET() {
  const user = await requireChatGPTUser("/plato");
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
