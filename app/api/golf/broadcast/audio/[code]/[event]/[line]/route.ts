// GET /api/golf/broadcast/audio/:code/:event/:line → one recorded announcer line (MP3).
// Recordings never change, so the CDN keeps them: each line is read from the database about once.
import { golfRpc } from "../../../../../../../golf/lib/api";

export const runtime = "nodejs";

export async function GET(_req: Request, { params }: { params: Promise<{ code: string; event: string; line: string }> }) {
  const { code, event, line } = await params;
  const c = code.toUpperCase();
  if (!/^[A-Z0-9]{6}$/.test(c) || !/^\d{1,12}$/.test(event) || !/^[0-7]$/.test(line)) {
    return new Response("Not found", { status: 404 });
  }
  let b64: string | null = null;
  try {
    b64 = await golfRpc<string | null>("golf_broadcast_audio", { p_code: c, p_event: Number(event), p_line: Number(line) });
  } catch {
    return new Response("Unavailable", { status: 502, headers: { "Cache-Control": "no-store" } });
  }
  if (!b64) return new Response("Not found", { status: 404, headers: { "Cache-Control": "no-store" } });
  const bytes = Buffer.from(b64, "base64");
  return new Response(bytes, {
    headers: {
      "Content-Type": "audio/mpeg",
      "Content-Length": String(bytes.length),
      "Cache-Control": "public, max-age=86400, s-maxage=86400, immutable",
    },
  });
}
