// The chat box talks to this route, which adds the signed-in player's session (an httpOnly cookie the
// browser code can't read). It sits under /golf because that is where the cookie is sent.
import { golfRpc } from "../../lib/api";
import { getPlayerToken } from "../../lib/me";

const ROOM = /^(group|live:[A-Z0-9]{6})$/;

async function call(fn: string, args: Record<string, unknown>) {
  const token = await getPlayerToken();
  if (!token) return Response.json({ error: "signed_out" }, { status: 401 });
  try {
    const r = await golfRpc<{ error?: string }>(fn, { p_token: token, ...args });
    const status = r?.error === "signed_out" ? 401 : r?.error ? 400 : 200;
    return Response.json(r, { status, headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    console.error(`golf chat: ${fn} failed`, e);
    return Response.json({ error: "Chat is not available right now." }, { status: 502 });
  }
}
const bad = () => Response.json({ error: "Bad chat request." }, { status: 400 });

export async function GET(request: Request) {
  const q = new URL(request.url).searchParams;
  const room = q.get("room") ?? "";
  const after = Number(q.get("after") ?? 0);
  if (!ROOM.test(room) || !Number.isSafeInteger(after)) return bad();
  return call("golf_chat_feed", { p_room: room, p_after: after });
}

export async function POST(request: Request) {
  const b = (await request.json().catch(() => ({}))) as { room?: unknown; body?: unknown };
  if (typeof b.room !== "string" || !ROOM.test(b.room) || typeof b.body !== "string") return bad();
  return call("golf_chat_post", { p_room: b.room, p_body: b.body.slice(0, 2000) });
}

export async function DELETE(request: Request) {
  const b = (await request.json().catch(() => ({}))) as { id?: unknown; adminPin?: unknown };
  if (!Number.isSafeInteger(b.id)) return bad();
  return call("golf_chat_delete", { p_id: b.id, p_admin_pin: typeof b.adminPin === "string" ? b.adminPin : null });
}
