// POST /api/golf/scan-card { pin, group, images: [{ mediaType, data }] } → { reading }
// Control panel only: the admin PIN is checked before the AI is called.
import { golfRpc } from "../../../golf/lib/api";
import { NO_GROUP } from "../../../golf/lib/group";
import { CardError, readScorecard } from "../../../lib/golf/card-reader";

export const runtime = "nodejs";
export const maxDuration = 120;

const TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);
const MAX_IMAGES = 4;
const MAX_BASE64 = 3_000_000; // per photo; the page shrinks photos well below this

export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as { pin?: unknown; group?: unknown; images?: unknown };
  const pin = String(body.pin ?? "");
  const images = (Array.isArray(body.images) ? body.images : []) as { mediaType?: string; data?: string }[];
  if (!images.length || images.length > MAX_IMAGES) return Response.json({ error: `Add 1 to ${MAX_IMAGES} photos of the card.` }, { status: 400 });
  if (images.some((i) => !TYPES.has(String(i.mediaType)) || typeof i.data !== "string" || !i.data || i.data.length > MAX_BASE64)) {
    return Response.json({ error: "One of the photos could not be used. Try taking it again." }, { status: 400 });
  }

  try {
    const check = await golfRpc<{ ok?: boolean; error?: string }>("golf_claim_scan", { p_pin: pin }, undefined, String(body.group ?? "") || NO_GROUP);
    if (!check?.ok) return Response.json({ error: check?.error || "Wrong admin PIN.", pin: true }, { status: 403 });
  } catch {
    return Response.json({ error: "Could not check the PIN. Try again in a minute." }, { status: 502 });
  }

  try {
    const reading = await readScorecard(images.map((i) => ({ mediaType: i.mediaType as "image/jpeg", data: i.data as string })));
    return Response.json({ reading });
  } catch (e) {
    if (e instanceof CardError) return Response.json({ error: e.message }, { status: 502 });
    console.error("scorecard reader failed", e);
    return Response.json({ error: "The card could not be read right now. Try again." }, { status: 502 });
  }
}
